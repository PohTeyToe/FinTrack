import '@testing-library/jest-dom';

// Polyfill ResizeObserver, which jsdom lacks
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom exposes <dialog> but does not implement the browser's top layer.
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

// jsdom 25 has mouse events only
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? '';
    }
  } as typeof window.PointerEvent;
}

// jsdom has no layout to scroll
window.scrollBy = () => {};
