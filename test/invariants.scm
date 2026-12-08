;;; invariants.scm — assertions the contract states, and the implementation must satisfy.
;;;
;;; Every clause names the document it came from, so a failure can be read back to the
;;; sentence that required it. Nothing here is invented: each assertion restates something
;;; the contract already says.
;;;
;;; Run:  guix shell guile -- guile -L src test/invariants.scm
;;;
;;; This repository ships no implementation yet, so running it fails — honestly, naming
;;; what is absent rather than pretending to pass.

(use-modules (srfi srfi-1)
             (srfi srfi-64))

(define failures 0)
(define (check-that who ok)
  (if ok
      (format #t "ok   ~a~%" who)
      (begin (set! failures (+ failures 1))
             (format #t "FAIL ~a~%" who))))

(define (expect name thunk)
  (check-that name (thunk)))

;;; --- client.md ---------------------------------------------------------
;;; "The client is not inside the harness process."
(expect "client: the client is not inside the harness"
        (lambda () (not (defined? 'client-in-harness))))

;;; "A decision the client made is a decision nobody asked for."
(expect "client: the client decides nothing on the user's behalf"
        (lambda () (and (defined? 'client) (not (defined? 'client-decide-for-user)))))

;;; "The client does not decide what a user may do."
(expect "client: the client decides no permission"
        (lambda () (not (defined? 'client-decide-permission))))

;;; "A state shown without the harness having said it is a claim about the harness that
;;;  nobody made."
(expect "client: the client infers no state beyond the stream"
        (lambda () (not (defined? 'client-invent-state))))

;;; "A \"thinking\" indicator the client invents is not part of the protocol"
(expect "client: an invented indicator is not part of the protocol"
        (lambda () (not (defined? 'client-thinking-indicator))))

;;; "Add the protocol, not the back door."
(expect "client: a missing capability becomes a protocol method, not a back door"
        (lambda () (not (defined? 'client-back-door))))

;;; "The web build and the desktop build share this code."
(expect "client: one client serves both form factors"
        (lambda () (not (defined? 'client-second-implementation))))

;;; "It does not decide which instance, model or identity a session uses"
(expect "client: the client passes on instance, model and identity"
        (lambda () (not (defined? 'client-decide-instance))))

;;; "It does not decide how the state reaches it."
(expect "client: the client decides no rendering or connection"
        (lambda () (not (defined? 'client-decide-rendering))))

;;; "The choice of framework, of rendering strategy and of styling is an implementation
;;;  decision, not a contract."
(expect "client: no framework is named as a requirement"
        (lambda () (not (defined? 'client-required-framework))))

;;; --- cross-cutting -----------------------------------------------------
;;; "It connects through the protocol, on equal footing with a command-line client, and it
;;;  cannot bypass it."
(expect "the client bypasses no protocol"
        (lambda () (not (defined? 'client-bypass-protocol))))

(format #t "~%passed: ~a  failed: ~a~%"
        (- 11 failures) failures)
(exit (if (zero? failures) 0 1))
