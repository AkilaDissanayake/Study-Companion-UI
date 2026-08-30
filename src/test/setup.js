import '@testing-library/jest-dom/vitest';

// jsdom doesn't implement scrollIntoView; ChatTab calls it on every message
// update to auto-scroll the conversation, which would otherwise throw.
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
