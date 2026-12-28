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

// jsdom has no layout to scroll
window.scrollBy = () => {};
