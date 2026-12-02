const s=document.createElement("style");
s.textContent=`#mute,#feed{display:none!important}
#cl{position:fixed;left:22px;bottom:18px;z-index:99;transform:rotate(-6deg);transform-origin:left bottom;font-family:inherit;font-weight:900;line-height:.86;pointer-events:none}
#cl span{display:block;-webkit-text-stroke:3.5px #1f1030;color:transparent;-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 6px 0 #1f1030) drop-shadow(0 0 18px rgba(255,95,200,.85))}
#cl .a{font-size:74px;background-image:linear-gradient(180deg,#fff6a8 0%,#ffd23a 45%,#ff5fb0 100%)}
#cl .b{font-size:88px;background-image:linear-gradient(180deg,#fff 0%,#5ff2ff 45%,#8a5bff 100%)}`;
document.head.append(s);
const d=document.createElement("div");d.id="cl";d.innerHTML='<span class="a">PRATO</span><span class="b">MATTO</span>';
document.body.append(d);
const L=document.querySelector(".logo span");if(L)d.style.fontFamily=getComputedStyle(L).fontFamily;1
