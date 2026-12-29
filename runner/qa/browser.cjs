// Run against an empty test database only.
const {chromium} = require("playwright-core");
const assert = require("node:assert/strict");
const expected = require("./criteria.json");
const kind = require("./acceptance.json").kind;
const domain = kind === "expense" || kind === "inventory";
const expense = kind === "expense";
(async () => {
  const packaged = (await import("@sparticuz/chromium")).default;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {
    args:["--no-zygote","--disable-gpu"], executablePath: await packaged.executablePath()
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    await page.goto("http://127.0.0.1:8080");
    for (const story of expected) {
      const item = page.getByTestId(story.id);
      assert.ok((await item.textContent()).includes(story.title));
      for (const criterion of story.criteria) assert.ok((await item.textContent()).includes(criterion));
    }
    await page.getByLabel("Editor key",{exact:true}).fill("localqa");
    await page.getByLabel("New card",{exact:true}).fill("Complete review");
    if(domain) await page.getByRole("spinbutton",{name: expense ? "Amount in cents":"Stock count",exact:true}).fill(expense?"2510":"10");
    await page.getByRole("button",{name:"Add card",exact:true}).click();
    if(domain) {
      await page.getByTestId("totals").filter({hasText:expense?"$25.10":"10 units · 0 low stock"}).waitFor();
      await page.getByLabel("Edit Complete review").fill(expense?"1075":"5");
      await page.getByRole("button",{name:"Update",exact:true}).click();
      await page.getByTestId("totals").filter({hasText:expense?"$10.75":"5 units · 1 low stock"}).waitFor();
    }
    const state = page.getByLabel("Move Complete review");
    await state.selectOption("Done");
    await page.locator('section[data-status="Done"] article').waitFor();
    await page.reload();
    assert.equal(await state.inputValue(), "Done");
    assert(await state.isDisabled());
    const res = await page.request.put("http://127.0.0.1:8080/cards/1", {data:{title:"Complete review",status:"To do"}});
    assert.equal(res.status(),403);
    await page.reload();
    assert.equal(await state.inputValue(), "Done");
    if(domain) {
      assert((await page.getByTestId("totals").textContent()).includes(expense?"$10.75":"5 units · 1 low stock"));
      const card = await page.locator('section[data-status="Done"] article').textContent();
      assert(card.includes(expense?"$10.75":"Low stock"));
    }
    console.log("Browser acceptance passed");
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode = 1});
