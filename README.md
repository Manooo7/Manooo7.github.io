# QCsaber: quantum computing you can touch

Eight pages, built with React, the Astryx design system and Three.js:

- `/`: a 3D scroll world. One persistent scene (a glass Bloch sphere on a clay plinth, a six-qubit circuit on the floor) whose camera and qubit state are driven by native scroll.
- `/bloch/`: an interactive 3D Bloch sphere. Drag the qubit, set θ and φ, apply X, Y, Z, H, S, S†, T, T† or Rx/Ry/Rz by any angle, and read the state, probabilities and coordinates.
- `/teleport/`: quantum teleportation in six steps. Pick any message state, share a Bell pair, let Alice measure (at random or a chosen reading), send the two bits and watch Bob's fix. Alice's and Bob's labs are drawn apart, with a row of Bob's four possible qubits.
- `/dense-coding/`: superdense coding in five steps. Pick two bits, watch Alice's gate change only the pair's correlations, send her one qubit and watch Bob read both bits.
- `/qpe/`: quantum phase estimation step by step. Choose the hidden phase φ and 1 to 6 counting qubits, then walk through prepare, Hadamards, phase kickback (one controlled gate at a time), the inverse QFT and measurement.
- `/trotter/`: Trotterization in six steps: why it is needed (exact vs Trotter paths on a 3D Bloch sphere), the first- and second-order formulas with their error scaling, building R_XX, R_YY and R_ZZ, the transverse-field Ising chain on 1 to 6 qubits with your J and h, and any Hamiltonian you type (up to 6 qubits).
- `/vqe/`: the variational quantum eigensolver in eight steps: one picture of the whole algorithm, the hydrogen molecule on 4 qubits (Jordan–Wigner, 15 terms), Hartree–Fock, a two-dial ansatz, measuring the energy with shots, a 3D energy landscape, the optimiser with the parameter-shift rule, and the same loop on any Hamiltonian you type (up to 4 qubits).
- `/composer/`: a circuit composer for 1 to 6 qubits. Place gates by clicking or dragging, then read the state vector equation, every probability, and each qubit on its own Bloch sphere. The circuit is saved in the address, so a link shares it.

## Run it

    npm install
    npm run dev        # http://localhost:5173
    npm test           # simulator, composer, gate-rotation, QPE, Trotter, protocol and VQE tests
    npm run build      # static site in dist/

`/?still` snaps the homepage chapters into place (the same view reduced-motion visitors get).

## Edit your details

- About chapter (photo, studies, interests): `src/pages/Home.jsx`
- Research, education, coursework, skills, contact: `src/components/Research.jsx`
- Photo: `public/manohar.jpg`

## Where things are

- `src/lib/quantum.js`: the exact state-vector simulator (qubit 0 is the leftmost ket digit)
- `src/lib/circuit.js`: the composer's circuit model and state formatting
- `src/lib/protocols.js`: teleportation and superdense coding, stage by stage (tests in `tests/protocols.test.mjs`)
- `scripts/h2_hamiltonian.py`: computes the H₂ coefficients from scratch (STO-3G integrals, Jordan–Wigner); needs Python with numpy and scipy
- `src/components/SuggestBox.jsx`, `src/pages/Review.jsx` (`/review/`), `src/lib/suggestions.js`, `src/lib/firebase.js`: the "Suggest a change" box on every page and the private page where listed reviewers read the suggestions (Firebase project `qcsaber-b35f0`; tests in `tests/suggestions.test.mjs`)
- `firestore.rules`: who may add and who may read suggestions; paste into Firebase console, Firestore > Rules, after any change. Reviewers are documents in the `reviewers` collection (ID = email in lower case), added in the console
- `scripts/check_review_rules.mjs`: live check of the published rules as a stranger (adds one "/rules-check/" suggestion to delete afterwards)
- `src/three/webgl.js`: when a browser can't draw 3D, pages show a short note instead of going blank
- `scripts/capture_previews.py`: retakes the link-preview images in `public/previews/` (1200×630, one per page) from the running dev server; needs Chrome and Pillow
- `src/lib/vqe.js`: VQE: the H₂ model, energies, shot estimates, parameter-shift gradient, optimiser, general trial circuit, exact ground state (tests in `tests/vqe.test.mjs`)
- `src/three/landscape.js`, `src/components/VqeDiagram.jsx`: the 3D energy landscape and the one-picture algorithm diagram
- `src/styles/chart.css`: the line-chart styles shared by Trotterization and VQE
- `src/components/ProtocolCircuit.jsx`, `Labs.jsx`: the step-lit circuit drawing and the labs, channel and correlations shared by those two pages
- `src/styles/steps.css`: step dots, panels, circuits and sphere rows shared by the step-by-step pages
- `src/three/blochModel.js`: the 3D Bloch sphere used everywhere
- `src/three/blochStage.js`, `multiBloch.js`, `world.js`: the tool stage, the six small spheres, the scroll world
- `src/styles/site.css`: the design tokens (Astryx theme overrides: paper, ink, vermilion, teal)
- `brand/logo/`: the QCsaber logo kit: masters, `export/` (PNGs, favicon set), `GUIDELINES.md`, and `make_kit.py`, which also writes `src/components/Logo.jsx` (run `python brand/logo/make_kit.py` after changing the logo)
- `_old/`: the previous version of the site, kept for reference (not linked)

## Publish (GitHub Pages)

`.github/workflows/deploy.yml` tests, builds and publishes the site on every push to `main`.

First time:
1. Create a public repository on GitHub. Name it `Manooo7.github.io` for the address https://manooo7.github.io/, or any other name for https://manooo7.github.io/<name>/.
2. In this folder: `git init -b main`, `git add .`, `git commit -m "First version"`, `git remote add origin https://github.com/Manooo7/<repo>.git`, `git push -u origin main`.
3. On GitHub: Settings > Pages > Build and deployment > Source: GitHub Actions. Then Actions > Deploy to GitHub Pages > Re-run (or push again).

Every update after that: edit, check with `npm run dev`, then `git add .`, `git commit -m "What changed"`, `git push`. The site updates in about a minute. If a test fails, the old site stays up and the Actions tab shows why.

`.gitignore` keeps `node_modules/`, `dist/`, the local design-tool folders and `_old/` out of the repository.
