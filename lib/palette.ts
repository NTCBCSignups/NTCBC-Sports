export const PALETTE_STORAGE_KEY = "palette";

/** Apply the palette before hydration to avoid a flash of the default colors. */
export const PALETTE_SCRIPT = `try{if(localStorage.getItem("${PALETTE_STORAGE_KEY}")==="sakura")document.documentElement.classList.add("sakura")}catch(e){}`;
