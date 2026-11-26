import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('AeroShield End-to-End & WCAG Accessibility Audit', () => {
  test('completes full family & community workflows with zero console/CSP errors and zero axe WCAG violations', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');

    // Wait for initial air quality plan load
    await expect(page.getByRole('heading', { name: /New Delhi \/ NCR, India/i })).toBeVisible();

    // Verify skip link focus
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /skip to main content/i });
    await expect(skipLink).toBeFocused();

    // Switch city to Lahore and regenerate plan
    await page.getByLabel(/urban smog region \/ city/i).selectOption('lahore');
    await page.getByRole('button', { name: /update tailored action plan/i }).click();
    await expect(page.getByRole('heading', { name: /Lahore, Pakistan/i })).toBeVisible();

    // Verify accessible data table toggle
    await page.getByRole('button', { name: /view accessible data table/i }).click();
    await expect(page.getByRole('table')).toBeVisible();

    // WCAG 2.1 AA full-page scan on Routine tab
    const routineScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(routineScan.violations).toEqual([]);

    // Keyboard tab navigation to Indoor Air Lab
    const routineTab = page.getByRole('tab', { name: /daily routine/i });
    await routineTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('heading', { name: /Indoor Air Quality Simulator/i })).toBeVisible();

    const indoorScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(indoorScan.violations).toEqual([]);

    // Choice Impact & Swaps tab — toggle a swap and confirm chart legend accessibility
    await page.getByRole('tab', { name: /choice impact & swaps/i }).click();
    await expect(page.getByText(/Direct Impact of Your Active Choices/i)).toBeVisible();
    const firstSwap = page.getByRole('checkbox').first();
    await firstSwap.click();
    await firstSwap.click();

    // Community Hub tab
    await page.getByRole('tab', { name: /community hub/i }).click();
    await expect(page.getByText(/Ready-to-Launch Community Actions/i)).toBeVisible();

    // Ask GenAI Advisor tab
    await page.getByRole('tab', { name: /ask genai advisor/i }).click();
    await page.getByRole('button', { name: /When is the safest 15-minute window/i }).click();
    await expect(page.getByText(/Impact Note:/i).first()).toBeVisible();
    await expect(page.getByLabel('Follow-up questions').getByRole('button').first()).toBeVisible();

    const chatScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(chatScan.violations).toEqual([]);

    // Mobile responsive viewport check (375x812) with zero horizontal overflow & zero axe violations
    await page.setViewportSize({ width: 375, height: 812 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const mobileScan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(mobileScan.violations).toEqual([]);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
