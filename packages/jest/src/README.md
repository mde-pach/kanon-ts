# @kanon/jest

Runs Gherkin scenarios as Jest tests, through its preset, with `NODE_OPTIONS=--experimental-vm-modules`.
Jest has no `test.extend`, so steps receive an empty object first, then the values their Cucumber
Expression matched.
