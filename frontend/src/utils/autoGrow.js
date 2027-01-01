// Textareas that grow with their content instead of trapping text in an inner scroller on phones.
// Use as ref={autoGrow} and onInput={(e) => autoGrow(e.currentTarget)}.
export const autoGrow = (el) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`; // + top/bottom border (border-box)
};
