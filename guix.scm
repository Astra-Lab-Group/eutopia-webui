;; Everything a contributor needs, and everything CI needs. No network at build time.
;;
;;   guix shell -D -f guix.scm -- make check

(use-modules (gnu packages guile)
             (gnu packages python)
             (gnu packages python-xyz)
             (guix build-system trivial)
             (guix gexp)
             (guix packages))

(package
  (name "eutopia-webui-dev")
  (version "0")
  (source #f)
  (build-system trivial-build-system)
  (arguments
   (list #:builder #~(mkdir-p (string-append #$output "/share"))))
  (inputs (list guile-3.0
                python
                python-mkdocs
                python-mkdocs-material
                python-pymdown-extensions))
  (synopsis "Development environment for the eutopia WebUI")
  (description
   "Guile, and the Python interpreter and site toolchain the document checks use.")
  (home-page "https://github.com/Astra-Lab-Group/eutopia-webui")
  (license #f))
