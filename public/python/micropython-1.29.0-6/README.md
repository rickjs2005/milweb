# MicroPython 1.29.0-6 (WebAssembly)

The Python interpreter the Lab's railing runs its one line of Python in (`../horizon.worker.mjs`).

- From the npm package `@micropython/micropython-webassembly-pyscript`, version `1.29.0-6`
  (MicroPython v1.29.0-6.gc763859f35, built 2026-08-25): the WebAssembly port, PyScript variant.
- The two files are the package's own, unchanged:
  - `micropython.mjs`  sha256 `26cc7a99064a16518ab9a695e848efb248bfce504aee56ae73b2af35f3dcbf8b`
  - `micropython.wasm` sha256 `d5913c9327072e71d3e7a2e9384ea326f7d784bcc2f50a01b602c52bd2bdcafd`
- Licence: MIT (`LICENSE.txt`, from the MicroPython repository at the tag v1.29.0).
- Served by the site itself; nothing is fetched from another address. To change the version, add
  the new one in a folder of its own beside this one and point the worker at it.
