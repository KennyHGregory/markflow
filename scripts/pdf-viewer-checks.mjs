import assert from 'node:assert/strict';

export async function checkPdfViewer(surface) {
  const viewer = surface.locator('.mf-embed-pdf');
  const metrics = () => viewer.evaluate(element => {
    const viewport = element.querySelector('.mf-pdf-viewport'), canvas = element.querySelector('canvas');
    return { height: element.getBoundingClientRect().height, width: element.getBoundingClientRect().width,
      viewportHeight: viewport.clientHeight, viewportWidth: viewport.clientWidth,
      scrollHeight: viewport.scrollHeight, scrollWidth: viewport.scrollWidth,
      canvasWidth: parseFloat(canvas.style.width), canvasHeight: parseFloat(canvas.style.height) };
  });
  const wait = async condition => {
    const end = Date.now() + 10000;
    while (!condition(await metrics())) {
      assert(Date.now() < end, 'PDF layout did not settle');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  };
  await wait(value => value.canvasHeight > 0 && value.scrollHeight <= value.viewportHeight + 1 && value.scrollWidth <= value.viewportWidth + 1);
  const initial = await metrics();
  if (!await viewer.evaluate(element => element.classList.contains('mf-pdf-fixed-height'))) {
    assert(initial.viewportWidth - initial.canvasWidth <= 36, 'Proportional viewer fits the page without wide side gutters');
  }
  await viewer.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await wait(value => value.canvasWidth > initial.canvasWidth * 1.2);
  const zoomed = await metrics();
  assert.equal(zoomed.height, initial.height, 'Zoom must not enlarge the embed');
  assert.equal(zoomed.width, initial.width, 'Zoom must not widen the embed');
  assert(zoomed.scrollHeight > zoomed.viewportHeight || zoomed.scrollWidth > zoomed.viewportWidth, 'Zoom scrolls inside the viewer');
  await viewer.getByLabel('PDF zoom', { exact: true }).selectOption('page');
  await wait(value => value.scrollHeight <= value.viewportHeight + 1 && value.scrollWidth <= value.viewportWidth + 1);
  await viewer.getByRole('button', { name: 'Toggle page list', exact: true }).click();
  await viewer.locator('.mf-pdf-pages').getByRole('button', { name: 'Page 2', exact: true }).click();
  await viewer.locator('canvas[aria-label$="page 2 of 2"]').waitFor();
  assert.equal(await viewer.getByLabel('Page number', { exact: true }).inputValue(), '2');
  await viewer.getByRole('button', { name: 'Toggle page list', exact: true }).click();
  await viewer.getByLabel('Page number', { exact: true }).fill('1');
  await viewer.getByLabel('Page number', { exact: true }).press('Enter');
  await viewer.locator('canvas[aria-label$="page 1 of 2"]').waitFor();
  await viewer.getByRole('button', { name: 'More PDF options', exact: true }).click();
  await viewer.getByRole('button', { name: 'Rotate clockwise', exact: true }).click();
  await wait(value => value.canvasWidth > value.canvasHeight && value.scrollHeight <= value.viewportHeight + 1);
  // Return to portrait for the screenshots and subsequent checks.
  for (let i = 0; i < 3; i++) {
    await viewer.getByRole('button', { name: 'More PDF options', exact: true }).click();
    await viewer.getByRole('button', { name: 'Rotate clockwise', exact: true }).click();
    await wait(value => i === 1 ? value.canvasWidth > value.canvasHeight : value.canvasHeight > value.canvasWidth);
  }
  assert.equal(await viewer.getByRole('button', { name: 'Edit embed source', exact: true }).count(), 1);
}
