;;; The model is the only scripted component. Each call depends on the
;;; preceding result. Browser text is never interpolated into a command.
(use-modules (srfi srfi-1) (eutopia llm) (eutopia program))

(define (terminal n command)
  (llm-message (list 'role 'assistant)
               (list 'content
                     (list (tool-call-block
                            (list 'id (string-append "call-" (number->string n)))
                            (list 'name 'terminal)
                            (list 'arguments (list (cons 'command command))))))))

(define (answer text)
  (llm-message (list 'role 'assistant) (list 'content (list (text-block text)))))

(define (latest-user-text messages)
  (let find ((ms (reverse messages)))
    (cond ((null? ms) #f)
          ((eq? (message-role (car ms)) 'user)
           (let blocks ((bs (message-content (car ms))))
             (cond ((null? bs) #f)
                   ((eq? (block-kind (car bs)) 'text) (block-payload (car bs)))
                   (else (blocks (cdr bs))))))
          (else (find (cdr ms))))))

(define workspace (string-append (getenv "TMPDIR") "/workspace"))
(define attachment-root (string-append (getenv "TMPDIR") "/attachments"))
(mkdir workspace #o700)
(define document (string-append (getenv "TMPDIR") "/deployment.scm"))

(llm-register-format! 'browser-script
  (lambda (request)
    (let* ((messages (assq-ref request 'messages))
           (task (latest-user-text messages))
           (turn (take-while (lambda (m) (not (eq? (message-role m) 'user)))
                             (reverse messages)))
           (results (filter (lambda (m) (eq? (message-role m) 'tool)) (reverse turn)))
           (n (length results))
           (last-result (and (positive? n)
                             (assq-ref (block-payload (car (message-content (last results)))) 'content))))
      (cond ((equal? task "attachment test") (answer "attachment received"))
            ((equal? task "branch first") (answer "reply first"))
            ((equal? task "branch second") (answer "reply second"))
            ((equal? task "replacement text") (answer "reply replacement"))
            ((zero? n) (terminal 1 "echo browser-marker > marker && echo written"))
            ((and (= n 1) (string=? (string-trim-both last-result) "written"))
             (terminal 2 "cat marker"))
            (else (answer (string-append "got: " last-result)))))))

(call-with-output-file document
  (lambda (port)
    (write `(eutopia
             (instance (name "browser-test") (role executor))
             (profile web)
             (patch
              (component (id llm)
                         (config ((format browser-script) (model "scripted")
                                  (endpoint "memory://") (window 200000))))
              (component (id approval) (config ((ask-for (run-command)))))
              (component (id attachment) (config ((root ,attachment-root))))
              (component (id tool-terminal) (config ((workspace ,workspace))))))
           port)))
((boot-serve document 'web))
