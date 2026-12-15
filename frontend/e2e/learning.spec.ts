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
