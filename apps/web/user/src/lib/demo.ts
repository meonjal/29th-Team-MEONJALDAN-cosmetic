/** 컴퓨터처럼 넓고 마우스를 쓰는 화면. 여기서는 앱을 휴대폰 목업 안에 띄운다. */
export const DESKTOP =
  '(min-width: 960px) and (min-height: 480px) and (hover: hover) and (pointer: fine)';

/** 목업 안에 띄울 주소. 우리 앱의 화면이 아니면 첫 화면으로 보낸다. */
export function screenOf(at: string | null) {
  return at && /^\/(?![/\\])/.test(at) && !/^\/demo(?![\w-])/.test(at)
    ? at
    : '/';
}

/** 화면을 그리기 전에 실행한다. 컴퓨터면 목업 화면으로, 휴대폰에서 목업 주소를 열면 앱으로 보낸다. */
export const ROUTE = `(function(){
var l=location,p=l.pathname;
if(self!==top){try{if(/^\\/demo\\/?$/.test(parent.location.pathname))document.documentElement.dataset.framed=''}catch(e){}return}
var wide=matchMedia('${DESKTOP}').matches,demo=/^\\/demo\\/?$/.test(p);
if(p==='/'&&/[?&]login=/.test(l.search))return;
if(wide&&!demo&&!/^\\/ds(\\/|$)/.test(p))l.replace('/demo'+(p==='/'?'':'?at='+encodeURIComponent(p+l.search)));
if(!wide&&demo){var at=new URLSearchParams(l.search).get('at')||'/';l.replace(/^\\/(?![\\/\\\\])/.test(at)&&!/^\\/demo/.test(at)?at:'/')}
})()`;
