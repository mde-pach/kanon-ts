Feature: Pages come only from a passing run

  After a run in which every scenario passed, the documentation model is written to
  .kanon/pages.json, for the documentation site.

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

  Scenario: A passing run writes the pages
    Given the file "src/shop/__tests__/unit/cart.feature":
      """
      @adr-0001
      Feature: Cart
        A cart holds what a customer picked.

        Scenario: A new cart is empty
          Given a new cart
          Then the cart holds 0 items
          And the receipt reads:
            ```
            Nothing yet
            ```
      """
    When the tests run and pages are written
    Then 1 scenario passes
    And the page "Cart" shows the scenario "A new cart is empty":
      """
      Given a new cart
      Then the cart holds [0] items
      And the receipt reads:
          Nothing yet
      """
    And the page "Cart" shows the text "A cart holds what a customer picked."
    And the decision list shows:
      """
      0001 Carts start empty · Accepted · 2026-12-01
      Chosen option: "Nothing", because a customer adds what they want.
      """
    And the page "0001 Carts start empty" lists the scenario "A new cart is empty" from "Cart"

  Scenario: Areas list their features, with the first sentence of each README
    Given the file "src/shop/README.md":
      """
      # Shop

      Sells what the customers picked. It keeps a cart per customer.
      """
    And the file "src/shop/__tests__/unit/cart.feature":
      """
      Feature: Cart
        A cart holds what a customer picked. It starts empty.

        Scenario: A new cart is empty
          Given a new cart
          Then the cart holds 0 items
      """
    When the tests run and pages are written
    Then the page "Internals" lists "Shop": "Sells what the customers picked."
    And the page "Shop" lists "Cart": "A cart holds what a customer picked."
    And the page "Shop" shows the text "It keeps a cart per customer."

  Scenario: Entry points say what the system does
    Given the file "kanon.toml":
      """
      [[entrypoint]]
      name = "Shop front"
      path = "src/front"
      """
    And step definitions in "src/front/__tests__/integration":
      | keyword | expression          |
      | When    | a customer checks out |
      | Then    | the order is placed   |
    And the file "src/front/__tests__/integration/checkout.feature":
      """
      Feature: Checkout
        A customer pays for their cart.

        Scenario: Checking out places the order
          When a customer checks out
          Then the order is placed
      """
    When the tests run and pages are written
    Then the page "Entry points" lists "Shop front"
    And the page "Shop front" lists "Checkout": "A customer pays for their cart."

  Scenario: Each step opens on its own step definition
    Given step definitions in "src/front/__tests__/unit":
      | keyword | expression      |
      | When    | a customer pays |
    And the file "src/front/__tests__/unit/payment.feature":
      """
      Feature: Payment
        Scenario: Paying
          When a customer pays
      """
    And the file "src/shop/__tests__/unit/cart.feature":
      """
      Feature: Cart
        Scenario: A new cart is empty
          Given a new cart
      """
    When the tests run and pages are written
    Then 2 scenarios pass
    And on the page "Payment", the step "a customer pays" opens on its step definition in "src/front/__tests__/unit"
    And on the page "Cart", the step "a new cart" opens on its step definition in "src/shop/__tests__/unit"

  Scenario: A failing run writes no pages
    Given the file "src/shop/__tests__/unit/cart.feature":
      """
      @adr-0001
      Feature: Cart
        Scenario: A new cart is empty
          Given a new cart
          Then the cart is gone
      """
    When the tests run and pages are written
    Then 1 scenario fails
    And no pages are written

  Scenario: The README is the home page, and the hand-written documents are the guides
    Given the file "README.md":
      """
      # Corner shop

      Sells what the customers picked.
      """
    And the file "docs/index.md":
      """
      # Using the shop

      Start with [getting started](getting-started.md).
      """
    And the file "docs/getting-started.md":
      """
      # Getting started
      """
    And the file "docs/howto/refunds.md":
      """
      # Refunds
      """
    And the file "kanon.toml":
      """
      [docs]
      include = ["docs/getting-started.md", "docs/howto"]
      """
    And the file "src/shop/__tests__/unit/cart.feature":
      """
      Feature: Cart

        Scenario: A new cart is empty
          Given a new cart
          Then the cart holds 0 items
      """
    When the tests run and pages are written
    Then the page "Corner shop" shows the text "Sells what the customers picked."
    And the navigation section "Guides" opens with the page "Using the shop"
    And the navigation section "Guides" holds:
      """
      Getting started
      Howto
        Refunds
      """
    And the page "Using the shop" shows the text "[getting started](../getting-started.md)"
