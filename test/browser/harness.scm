;;; The model is the only scripted component. Each call depends on the
;;; preceding result. Browser text is never interpolated into a command.
(use-modules (srfi srfi-1) (eutopia llm) (eutopia program))

;; The harness reads and writes UTF-8 on its ports (the wire is UTF-8, a session file is
;; UTF-8). A process started without a locale — this script is spawned by the adapter, and
;; a service manager passes no LANG either — would read every non-ASCII character as `?`.
(setlocale LC_ALL "C.UTF-8")

(define (terminal n command)
  (llm-message (list 'role 'assistant)
               (list 'content
                     (list (tool-call-block
                            (list 'id (string-append "call-" (number->string n)))
                            (list 'name 'terminal)
                            (list 'arguments (list (cons 'command command))))))))

;; The todo tool: one call writes the whole list (todo.md §A list, replaced whole).
(define (todo-call n items)
  (llm-message (list 'role 'assistant)
               (list 'content
                     (list (tool-call-block
                            (list 'id (string-append "todo-" (number->string n)))
                            (list 'name 'todo)
                            (list 'arguments (list (cons 'items items))))))))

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
      ;; The provider reports what this call cost, the way a real one does: the counts are
      ;; its own, and the cache read is reported because this provider has one. The session
      ;; records them (session.md §Record entries) and `session-usage` sums them.
      (let ((emit (assq 'on-event request)))
        (when emit
          ((cdr emit) (llm-usage (prompt 1200) (completion 340) (cache-read 900)))))
      (cond
            ;; A message in the reader's own script is answered with the same script: the
            ;; transcript is the place a reader checks that their text arrived unchanged.
            ((and task (string-contains task "中文测试"))
             (answer (string-append "echo: " task)))
            ((equal? task "attachment test") (answer "attachment received"))
            ((equal? task "branch first") (answer "reply first"))
            ((equal? task "branch second") (answer "reply second"))
            ((equal? task "replacement text") (answer "reply replacement"))
            ;; A todo turn: the model writes a list, then reports it read back.
            ((string-prefix? "todo" (or task ""))
             (if (zero? n)
                 (todo-call 1 '((id . "step-1") (status . "completed") (content . "first step"))
                            '((id . "step-2") (status . "in_progress") (content . "second step")))
                 (answer (string-append "todo written: " (string-trim-both (or last-result ""))))))
            ((zero? n) (terminal 1 "echo browser-marker > marker && echo written"))
            ((and (= n 1) (string=? (string-trim-both last-result) "written"))
             (terminal 2 "cat marker"))
            (else (answer (string-append "got: " last-result)))))))

(call-with-output-file document
  (lambda (port)
    (write `(ipsitas
             (name "browser-test") (role executor)
             (profile web)
             (patch
              (component (id llm)
                         ;; protocol.md §Models: the deployment's document names each model
                         ;; with its own description. The scripted model names three reasoning
                         ;; efforts so the composer's selector has a contract to follow; a
                         ;; model that named none would draw no control at all.
                         (config ((format browser-script) (model "scripted")
                                  (endpoint "memory://") (window 200000)
                                  (models (((id "scripted")
                                            (label "Scripted model")
                                            (provider "scripted")
                                            (reasoning (minimal standard heavy))))))))
              ;; protocol.md §Approval: a surface shows the preset in force, so the deployment
              ;; has to name one for there to be a figure. `manual` runs an empty chain — the
              ;; same as naming none — so this changes what is drawn, not what is asked.
              (component (id approval) (config ((preset "manual") (ask-for (run-command)))))
              (component (id attachment) (config ((root ,attachment-root))))
              (component (id tool-terminal) (config ((workspace ,workspace))))))
           port)))
((boot-serve document 'web))
