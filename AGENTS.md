# Workspace Git & Deployment Rule

- **Always Update GitHub**: Whenever you make and verify code, configuration, or test changes in this repository, commit the changes with a clear commit message and push them to GitHub (`origin`, `https://github.com/Prathamesh123KPM/Growmore-CRM-NEW.git`, branch `main`) before concluding your response.
- **Safety & Hygiene**:
  - Verify `npm run lint` and relevant tests pass before committing and pushing.
  - Keep `.env*`, `node_modules/`, `dist/`, and `dist.zip` excluded via `.gitignore` — never commit secrets or credentials.
  - When UI/app code changes, rebuild `dist/` (`npm run build`) and update `dist.zip` as needed locally for deployment while pushing tracked source changes to `origin/main`.
