Feature: The documentation site

  The site shows the pages of the documentation model.

  Background:
    Given a project
    And the file "docs/decisions/0001-carts-start-empty.md":
      """
      ---
      status: accepted
      date: 2026-12-01
      ---

      # Carts start empty

      ## Context and Problem Statement

      What does a new cart hold?

      ## Considered Options

      * Nothing
      * A welcome gift

      ## Decision Outcome

      Chosen option: "Nothing", because a customer adds what they want.
      """
    And step definitions in "src/shop/__tests__/unit":
      | keyword | expression                 |
      | Given   | a new cart                 |
      | Then    | the cart holds {int} items |
      | Then    | the receipt reads:         |

  Scenario: The documentation site shows the pages
    Given the file "src/shop/__tests__/unit/cart.feature":
      """
      @adr-0001
      Feature: Cart
        Scenario: A new cart is empty
          Given a new cart
          Then the cart holds 0 items
      """
    When the tests run and pages are written
    And the documentation site is built
    Then the site's page "Cart" reads "A new cart is empty"
    And the site's page "0001 Carts start empty" reads "Chosen option"

  Scenario: Each module of a folder with several has its own page
    Given the file "src/shop/__tests__/unit/cart.feature":
      """
      @adr-0001
      Feature: Cart
        Scenario: A new cart is empty
          Given a new cart
          Then the cart holds 0 items
      """
    And the file "src/shop/basket.ts":
      """
      /**
       * Baskets: what a customer picks.
       *
       * @packageDocumentation
       */

      /** Return an empty basket. */
      export function empty(): string[] {
        return [];
      }
      """
    And the file "src/shop/receipt.ts":
      """
      /**
       * Receipts: what a customer paid.
       *
       * @packageDocumentation
       */

      /** A receipt's total. */
      export const total = 0;
      """
    When the tests run and pages are written
    And the documentation site is built
    Then the site's page "shop" reads "Baskets: what a customer picks."
    And the site's page "basket.ts" reads "Return an empty basket."
    And the site's page "receipt.ts" reads "Receipts: what a customer paid."
