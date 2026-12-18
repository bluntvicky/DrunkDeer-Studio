"""Help cards, keyboard navigation and mode controls in the editor.

Start Studio first, then run python tests/help.py with Playwright Chromium.
CHROMIUM_PATH selects a locally installed Chromium browser.
"""
import os
from playwright.sync_api import sync_playwright, expect


def check_help(page):
    page.goto("http://127.0.0.1:17876/?editor=drunkdeer")
    find = page.locator
    card = find("#settingHelp")
    page.click("#noCheck")
    trigger = find('[data-tip="rt"]')
    trigger.hover()
    expect(card).to_be_visible()
    trigger.click()
    page.mouse.move(1, 1)
    expect(card).to_have_class("pinned")
    page.keyboard.press("Escape")
    expect(card).not_to_be_attached()
    page.click('[data-tab="extra"]')
    expect(find("#aux")).to_be_hidden()
    expect(find("#pairs")).not_to_be_attached()
    page.click('[data-tip="plus"]')
    page.click('[data-compare="rdt"]')
    expect(card).to_contain_text("CS2")
    expect(find("#kind")).to_have_value("off")
    expect(find(".restore")).not_to_be_attached()
    page.click(".tipClose")
    page.select_option("#kind", "lw")
    page.click('#keyboard [data-id="64"]')
    find('#keyboard [data-id="66"]').click(modifiers=["Control"])
    page.click("#pair")
    expect(find("#first")).to_have_value("64")
    expect(find("#second")).to_have_value("66")
    page.click("#accept")
    page.click("#turbo")
    expect(find("#pairs")).not_to_be_attached()
    expect(find(".modeNotice")).to_contain_text("монитор")
    page.select_option("#kind", "rdt")
    expect(find("#turbo")).to_have_attribute("aria-checked", "false")
    expect(find(".pairKeys kbd")).to_have_text(["A", "D"])
    page.click(".pairKeys")
    expect(find("#press")).not_to_be_attached()
    page.keyboard.press("Escape")
    page.click(".restore")
    page.click("#device")
    page.click('[data-model="756"]')
    page.select_option("#kind", "rdt")
    page.click("#pair")
    page.click('[data-tip="release"]')
    expect(card).to_be_visible()
    page.keyboard.press("Escape")
    expect(card).not_to_be_attached()
    expect(find("#modal")).to_be_visible()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        # A fresh context isolates the test from personal profiles and WebHID.
        errors = []
        page = browser.new_page(reduced_motion="reduce")
        page.on("pageerror", lambda error: errors.append(str(error)))
        check_help(page)
        browser.close()
        assert not errors, errors
        print("Contextual help and mode controls OK")
