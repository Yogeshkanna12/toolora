export const INTRO_SEEN_KEY = "intro-seen";

/**
 * Runs inline, before first paint, on a full page load of the homepage. The
 * timer is a safety net: if the app's scripts fail, the page still opens.
 */
export const introBootstrapScript = `(function(){try{
var r=document.documentElement;
if(location.hash||localStorage.getItem("${INTRO_SEEN_KEY}"))return;
r.dataset.intro="play";
setTimeout(function(){if(r.dataset.intro==="play")delete r.dataset.intro},12000);
}catch(e){}})();`;
