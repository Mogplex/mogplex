import { expect, type Locator } from "@playwright/test";

/**
 * Asserts a kit segment (`.app-seg`) is selected: `aria-selected="true"` and
 * the segment's selected fill (`--app-main`, resolved through a probe in the
 * same track), which an unselected sibling does not have.
 */
export async function expectSelectedSegment(segment: Locator) {
  await expect(segment).toHaveAttribute("aria-selected", "true");
  // The fill eases in (and again when the theme settles); measure it settled.
  await segment.evaluate((element) =>
    Promise.all(element.getAnimations().map((animation) => animation.finished))
  );
  const [selected, expected, sibling] = await segment.evaluate((element) => {
    const track = element.parentElement ?? element;
    const probe = document.createElement("i");
    track.append(probe);
    probe.style.background = "var(--app-main)";
    const other = track.querySelector('.app-seg:not([aria-selected="true"])');
    const fills = [
      getComputedStyle(element).backgroundColor,
      getComputedStyle(probe).backgroundColor,
      other ? getComputedStyle(other).backgroundColor : "",
    ];
    probe.remove();
    return fills;
  });
  expect(selected).toBe(expected);
  expect(sibling).not.toBe(expected);
}
