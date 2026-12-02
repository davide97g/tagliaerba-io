// Logo "tagliaerba.io" sopra un frame di gioco (iniettato da itch/shots.sh).
const s=document.createElement("style");
s.textContent=`#mute,#feed{display:none!important}
#cl{position:fixed;left:18px;bottom:22px;z-index:99;transform:rotate(-5deg);transform-origin:left bottom;font-family:"Lilita One",sans-serif;line-height:1;white-space:nowrap;pointer-events:none;font-size:84px}
#cl span{-webkit-text-stroke:3.5px #1f1030;color:transparent;-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 6px 0 #1f1030) drop-shadow(0 0 16px rgba(255,95,200,.7))}
#cl .a{background-image:linear-gradient(180deg,#fff6a8 0%,#ffd23a 45%,#ff5fb0 100%)}
#cl .b{background-image:linear-gradient(180deg,#fff 0%,#5ff2ff 45%,#8a5bff 100%)}`;
document.head.append(s);
const d=document.createElement("div");d.id="cl";d.innerHTML='<span class="a">tagliaerba</span><span class="b">.io</span>';
document.body.append(d);1
