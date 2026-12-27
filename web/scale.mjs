// Everything is drawn a little smaller on a computer. The one number for that is --scale
// at the top of web/style.css. The browser then measures where something is in pixels of
// the screen, while styles and scrolling inside a box count the page's own pixels.
// Divide a measured distance by this before using it for one of those.
export const scale = () => {
  const { offsetWidth } = document.body;
  return document.body.getBoundingClientRect().width / offsetWidth || 1;
};
