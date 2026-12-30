import { expect, test, type Page } from "@playwright/test";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("practice, save, reload and review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  await page.goto("/");
  await expect(page.getByRole("link", { name: "官方网站" })).toHaveAttribute(
    "href",
    "https://lawexam.testa.plus",
  );
  await fits(page);
  await button(page, "数字推理，系统学习").click();
  const option = page.locator("[role=button][aria-pressed]").first();
  await option.focus();
  await page.keyboard.press("Enter");
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await button(page, "收藏此题").click();
  await expect(button(page, "收藏此题")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "提交答案").click();
  await expect(page.getByRole("status")).toBeVisible();
  await fits(page);
  await button(page, "下一题").click();
  await expect(page.getByText("题目 2/10")).toBeVisible();
  await page.reload();
  await expect(page.getByText("题目 2/10")).toBeVisible();
  await button(page, "学习主页").click();
  await button(page, "数字推理，科目分析").click();
  await expect(page.getByText("知识热力图", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /收藏 · / }).click();
  await expect(button(page, "收藏此题")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(errors).toEqual([]);
});

test("mock exam keeps selections until submission", async ({ page }) => {
  await page.goto("/");
  await button(page, "模拟考试").click();
  await page.getByLabel("题目数量").fill("2");
  await button(page, "开始考试").click();
  await expect(page.getByText("题目 1/2")).toBeVisible();
  const option = page.locator("[role=button][aria-pressed]").first();
  await option.click();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("整体解析")).toHaveCount(0);
  await fits(page);
  await button(page, "交卷").click();
  await button(page, "确认交卷").click();
  await expect(page.getByText("整体解析")).toBeVisible();
  await button(page, "下一题").click();
  await expect(page.getByText("未作答", { exact: true })).toBeVisible();
  await button(page, "查看学习记录").click();
  await expect(page.getByRole("heading", { name: "学习记录" })).toBeVisible();
});

test("import rejects invalid data and accepts a new subject", async ({
  page,
}, info) => {
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "导入题库" })
    .click();
  const upload = async (content: string) => {
    await page.locator('input[type="file"]').setInputFiles({
      name: "sample.json",
      mimeType: "application/json",
      buffer: Buffer.from(content),
    });
    await button(page, "确认导入").click();
  };
  await upload("[]");
  await expect(page.getByRole("alert")).toBeVisible();
  const subject = "测试-" + info.project.name;
  await upload(
    JSON.stringify([
      {
        subject,
        topic: "示例",
        type: 1,
        text: "示例",
        A: "甲",
        B: "乙",
        answer: "A",
      },
    ]),
  );
  await expect(page.getByText(/新增 1 题/)).toBeVisible();
  await button(page, "返回学习主页").click();
  await expect(button(page, subject + "，系统学习")).toBeVisible();
  await fits(page);
});

test("install a local subject, practice by type and set up an exam", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "学习主页" })).toBeVisible();
  const open = button(page, "选择科目");
  test.skip(!(await open.count()), "Local subject files are optional");
  await open.click();
  const track = info.project.name === "desktop" ? "法考" : "法硕";
  const name = track + " · 法理学";
  const group = page
    .locator("fieldset")
    .filter({
      has: page.getByRole("heading", { name: new RegExp("^" + track + " · ") }),
    })
    .last();
  await expect(button(page, "安装所选科目")).toBeVisible();
  await fits(page);
  for (const t of ["法考", "法硕"]) {
    const all = button(page, "取消全选" + t);
    if (await all.count()) await all.click();
  }
  const target = group.getByRole("checkbox", { name: /^法理学/ });
  test.skip(!(await target.count()), "Subject is optional");
  await target.check();
  await expect(page.getByText(/已选 1 科/)).toBeVisible();
  await button(page, "安装所选科目").click();
  await button(page, "开始学习").click();
  await button(page, track).click();
  await expect(button(page, "数字推理，系统学习")).toHaveCount(0);
  await button(page, name + "，科目分析").click();
  await expect(page.getByText("知识热力图")).toHaveCount(0);
  await page.getByRole("button", { name: /^多选题/ }).click();
  await expect(page.getByText("多选题", { exact: true })).toBeVisible();
  const opts = page.locator("[role=button][aria-pressed]");
  await opts.nth(0).click();
  await expect(button(page, "提交答案")).toBeDisabled();
  await opts.nth(1).click();
  const overall = page.getByText("整体解析", { exact: true });
  const hint = page.getByText("点击选项查看逐项解析。");
  await expect(overall).toHaveCount(0);
  await expect(hint).toHaveCount(0);
  await button(page, "提交答案").click();
  await expect(page.getByRole("status")).toBeVisible();
  await expect(overall).toBeVisible();
  await expect(hint).toBeVisible();
  const first = page.locator("[role=button][aria-expanded]").first();
  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  const analysis = first.locator("..").locator(".prose").nth(1);
  await expect(analysis).toBeVisible();
  await expect(analysis).not.toHaveText(/^非?正确选项 · /);
  await fits(page);
  await button(page, "模拟考试").click();
  await page.getByLabel("考试题型").selectOption("1");
  await page.getByLabel("题目数量").fill("1");
  await button(page, "开始考试").click();
  await expect(page.getByText("单选题", { exact: true })).toBeVisible();
  await opts.first().click();
  await expect(opts.first()).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(opts.first()).toHaveAttribute("aria-pressed", "true");
  await expect(overall).toHaveCount(0);
  await expect(hint).toHaveCount(0);
  await button(page, "交卷").click();
  await button(page, "确认交卷").click();
  await expect(page.getByRole("status")).toBeVisible();
  await expect(overall).toBeVisible();
  await expect(hint).toBeVisible();
  await fits(page);
});
