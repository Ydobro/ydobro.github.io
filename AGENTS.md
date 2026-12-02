# Repository Guidelines

## Project Structure

This repository contains a single-page portfolio built with Vite, Handlebars, Sass, and GSAP. The root `index.html` holds the page shell and social metadata. Edit individual sections in `src/partials/`, such as `intro.html` and `skills.html`. The root `index.js` loads `src/styles/style.scss` and the browser code in `src/js/`. Animation setup lives in `src/js/index.js`, and asset preloading helpers live in `src/js/utils.js`.

Keep images and fonts used by the source in `src/images/` and `src/fonts/`. Place assets that need a stable public URL in `public/`, such as the social preview at `/images/preview.png`.

## Build and Development

Use Node.js 20 to match the GitHub Pages workflow.

- `npm ci` installs dependencies from `package-lock.json`.
- `npm run dev` starts the Vite development server with live updates.
- `npm run build` generates the production site in `dist/`.
- `npm run preview` serves the production output locally after a build.

GitHub Actions builds and deploys `dist/` to GitHub Pages on pushes to `master`. Keep generated output out of commits.

## Coding Style and Naming

Use two-space indentation and follow `.prettierrc`. Write JavaScript as ES modules with single quotes, no semicolons or trailing commas, and parentheses around arrow function parameters. Use camelCase for JavaScript functions and kebab-case for HTML partials, such as `content-divider.html`. Follow the existing `_section.scss` naming pattern and BEM-style selectors such as `intro-title__line--main`.

## Testing

The repository has no automated test suite or coverage requirement. Run `npm run build` and inspect the production preview at mobile and desktop widths. For changes to animations or assets, check that the loading screen clears, images and fonts load, and the affected animations run without browser console errors.

## Commits and Pull Requests

Use short, descriptive commit subjects like `Update GitHub actions version` or `Fixed container width`. In pull requests, summarize what changed, describe how you verified it, link any related issue, and attach screenshots for visible changes.
