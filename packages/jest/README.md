# @kanon/jest

The Jest preset: Jest runs Gherkin scenarios, with `NODE_OPTIONS=--experimental-vm-modules`.
Jest has no `test.extend`, so steps receive an empty object first, then the values their
Cucumber Expression matched.
