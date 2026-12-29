;; Everything a contributor needs, and everything CI needs. No network at build time.
;;
;;   guix shell -L ../astra-guix -D -f guix.scm -- make check

(use-modules (gnu packages base)
             (gnu packages bash)
             (gnu packages guile)
             (gnu packages guile-xyz)
             (gnu packages virtualization)
             (gnu packages node)
             (astra packages pnpm)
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
  (inputs (list gnu-make
                bash-minimal
                bubblewrap
                node
                pnpm-12.16
                guile-3.0
                guile-json-4
                python
                python-mkdocs
                python-mkdocs-material
                python-pymdown-extensions))
  (synopsis "Development environment for the eutopia WebUI")
  (description
   "Guile, and the Python interpreter and site toolchain the document checks use.")
  (home-page "https://github.com/Astra-Lab-Group/eutopia-webui")
  (license #f))
