// Run against an empty test database only.
const {chromium} = require("playwright-core");
const assert = require("node:assert/strict");
const expected = require("./criteria.json");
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
      assert.ok((await item.innerText()).includes(story.title));
      for (const criterion of story.criteria) assert.ok((await item.textContent()).includes(criterion));
    }
    await page.getByLabel("Editor key",{exact:true}).fill("localqa");
    await page.getByLabel("New card",{exact:true}).fill("Complete review");
    await page.getByRole("button",{name:"Add card",exact:true}).click();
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
    console.log("Browser acceptance passed");
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode = 1});
