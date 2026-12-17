# Getting started with the prepared AL workspace

Open the `.code-workspace` file in this folder. It refers to `.` relatively; project and workspace can be moved together.

## What has been prepared
The chosen AL folder structure under `src`, targeted `.gitkeep` files and an adaptable `.gitignore`. In the modular profile object folders are created only for the selected modules. Existing files are not replaced by this new-project flow.

## Check the AL configuration
If you chose an `app.json` as a source, its text was taken over unchanged. Before use check in particular app ID, name, publisher, runtime, version references, ID ranges and dependencies for your target system. Taking it over is no compiler or complete schema check.

Without a chosen source this is only a prepared workspace, not yet a compilable AL app. Add a checked `app.json` before you compile. The official Microsoft AL extension is required separately for that; it is not installed automatically.

`AL: Go!` creates configuration files of its own for a new empty folder. The assistant does not start this command. If needed, create the configuration separately in an empty folder and take over only deliberately checked files. Do not run a second generator uncoordinated over this already prepared project. No `launch.json` and no real server/login data were created here.

Microsoft guide: https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-get-started-al-for-onprem

## Next steps
1. Check or complete the AL configuration for your environment.
2. Adapt the Git rules to your project; shared `.vscode` files can be versioned, local keys and credentials stay outside Git.
3. Create AL files deliberately in the intended object folder. Do not restructure existing AL files automatically.
4. Add agent instructions and concrete tickets after checking the project. This preparation step has not yet created complete agent documentation.
