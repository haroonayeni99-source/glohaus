# Recovery custody only

This reserved branch must NEVER be deployed or merged into main. Automatic deployments are disabled, the ignored-build command stops builds, and install/build commands fail closed. It exists only to scope an independent encrypted Owner recovery-key copy in Vercel. No key, credential or production backup belongs in Git. Continue all application development on the normal release branches.
