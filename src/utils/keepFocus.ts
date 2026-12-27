/**
 * Removes a row and moves the focus to the next row's button, or the one before, so that someone on a
 * keyboard does not start again from the top of the page.
 */
export const keepFocus = (button: HTMLElement, remove: () => void) => {
  const section = button.closest('section') ?? document.body;
  const buttons = Array.from(section.querySelectorAll<HTMLElement>('.remove'));
  const at = buttons.indexOf(button);
  const next = buttons[at + 1] ?? buttons[at - 1] ?? section.querySelector<HTMLElement>('[data-add]');
  remove();
  (next ?? document.getElementById('main'))?.focus();
};
