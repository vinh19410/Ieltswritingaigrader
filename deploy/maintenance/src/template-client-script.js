import { serializeJsonForScript } from './security.js'

export const I18N_DICTIONARY = {
  vi: {
    title: 'Đang bảo trì hệ thống — {brand}',
    titleRestored: 'Hệ thống đã sẵn sàng — {brand}',
    langLabel: 'Chọn ngôn ngữ hiển thị',
    statusMaint: 'Đang bảo trì hệ thống',
    statusRestored: 'Hệ thống đã hoạt động trở lại',
    headline: 'Hệ thống đang được nâng cấp lên Cloudflare',
    body: 'Phiên đăng nhập WriteBuddy đang tạm dừng trong lúc chúng tôi chuyển hạ tầng từ máy chủ hiện tại sang Cloudflare để cải thiện tốc độ chấm bài và độ ổn định. Toàn bộ bài viết IELTS, điểm chấm và tài khoản của bạn vẫn an toàn tuyệt đối.',
    etaLabel: 'Thời gian dự kiến còn lại',
    etaFinishAt: 'Dự kiến hoàn tất lúc {eta} (giờ địa phương)',
    noEtaTitle: 'Đang tiến hành nâng cấp hạ tầng',
    noEtaDesc: 'Đội ngũ kỹ thuật đang hoàn tất quá trình chuyển đổi và sẽ mở lại đăng nhập sớm nhất có thể.',
    overrunTitle: 'Đang hoàn tất những bước cuối cùng',
    overrunDesc: 'Quá trình chuyển đổi mất thêm ít phút so với dự kiến để đảm bảo dữ liệu an toàn. Vui lòng kiểm tra lại sau giây lát.',
    stepperLabel: 'Tiến độ chuyển đổi hạ tầng',
    activeBadge: 'Đang thực hiện',
    completedLabel: 'Hoàn thành',
    upcomingLabel: 'Sắp tới',
    steps: ['Tạm khóa đăng nhập', 'Chuyển dữ liệu lên Cloudflare', 'Kiểm tra hệ thống', 'Mở lại dịch vụ'],
    check: 'Kiểm tra lại trạng thái',
    checking: 'Đang kiểm tra...',
    signIn: 'Đăng nhập ngay',
    stillMaint: 'Đã kiểm tra lúc {time} — Hệ thống vẫn đang bảo trì.',
    networkFallback: 'Đã kiểm tra lúc {time} — Hệ thống vẫn đang chuyển đổi hạ tầng, vui lòng thử lại sau.',
    fileReload: 'Đang tải lại trang ở chế độ xem trước tĩnh...',
    restoredTitle: 'Nâng cấp đã hoàn tất!',
    restoredBody: '{brand} đã sẵn sàng trên hạ tầng Cloudflare. Bạn có thể đăng nhập lại ngay bây giờ.',
    supportPrefix: 'Cần hỗ trợ?',
    supportLink: 'Liên hệ hỗ trợ',
    noscript: 'Trình duyệt đang tắt JavaScript. Vui lòng tải lại trang sau vài phút để kiểm tra trạng thái đăng nhập.',
  },
  en: {
    title: 'Scheduled Maintenance — {brand}',
    titleRestored: 'Service Restored — {brand}',
    langLabel: 'Select display language',
    statusMaint: 'Scheduled Maintenance',
    statusRestored: 'Service Restored',
    headline: "We're upgrading to Cloudflare",
    body: 'WriteBuddy sign-in is temporarily paused while we migrate our infrastructure from our origin server to Cloudflare for faster essay grading and higher reliability. All your IELTS essays, scores, and account data remain completely safe.',
    etaLabel: 'Estimated time remaining',
    etaFinishAt: 'Estimated completion at {eta} (local time)',
    noEtaTitle: 'Infrastructure upgrade in progress',
    noEtaDesc: 'Our engineering team is completing the migration and will reopen sign-in as soon as possible.',
    overrunTitle: 'Finalizing the last steps',
    overrunDesc: 'The migration is taking a few extra minutes to verify data integrity. Please check back shortly.',
    stepperLabel: 'Migration progress',
    activeBadge: 'In progress',
    completedLabel: 'Completed',
    upcomingLabel: 'Upcoming',
    steps: ['Login paused', 'Migrating to Cloudflare', 'System verification', 'Restoring service'],
    check: 'Check Status',
    checking: 'Checking status...',
    signIn: 'Sign in now',
    stillMaint: 'Checked at {time} — Maintenance is still in progress.',
    networkFallback: 'Checked at {time} — Infrastructure migration is still underway, please try again shortly.',
    fileReload: 'Reloading page in static preview mode...',
    restoredTitle: 'Upgrade complete!',
    restoredBody: '{brand} is now live on Cloudflare. You can sign in again now.',
    supportPrefix: 'Need help?',
    supportLink: 'Contact support',
    noscript: 'JavaScript is disabled. Please refresh this page in a few minutes to check if sign-in is back.',
  },
}

export function renderClientScript(clientConfig) {
  const cfgJson = serializeJsonForScript(clientConfig)
  const dictJson = serializeJsonForScript(I18N_DICTIONARY)

  return `(function(){
var CFG=${cfgJson};
var I18N=${dictJson};
var card=document.getElementById('maint-card');
var etaCard=document.getElementById('eta-card');
var etaDigits=document.getElementById('eta-digits');
var etaFinish=document.getElementById('eta-finish');
var checkBtn=document.getElementById('check-status-btn');
var checkLabel=document.getElementById('check-btn-label');
var feedbackRegion=document.getElementById('feedback-region');
var statusText=document.getElementById('status-pill-text');
var langBtns=document.querySelectorAll('.lang-btn');
var stepEls=document.querySelectorAll('.step-item');
var state='idle';
var lang=CFG.defaultLang==='en'?'en':'vi';
var endIso=CFG.estimatedEndTime||null;
var activeStep=CFG.step||2;
var timer=null;
try{var saved=window.localStorage.getItem('locale');if(saved==='vi'||saved==='en')lang=saved;}catch(_e){}
function fmt(tpl,vars){return String(tpl||'').replace(/\\{(\\w+)\\}/g,function(_,k){return vars[k]!==undefined?vars[k]:'';});}
function setElText(id,val){var el=document.getElementById(id);if(el)el.textContent=val;}
function stopTimer(){if(timer){clearInterval(timer);timer=null;}}
function formatEtaDate(iso){
  var ms=Date.parse(iso);if(!isFinite(ms))return '';
  try{return new Intl.DateTimeFormat(lang==='vi'?'vi-VN':'en-US',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',timeZoneName:'short'}).format(new Date(ms));}catch(_e){return iso;}
}
function formatNow(){
  try{return new Intl.DateTimeFormat(lang==='vi'?'vi-VN':'en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date());}catch(_e){return new Date().toTimeString().slice(0,8);}
}
function syncRestoredText(){
  var d=I18N[lang],ok=state==='restored';
  setElText('restored-title',ok?d.restoredTitle:'');
  setElText('restored-body',ok?fmt(d.restoredBody,{brand:CFG.appName}):'');
}
function updateSteps(){
  var restored=state==='restored',d=I18N[lang];
  for(var i=0;i<stepEls.length;i++){
    var num=i+1;var st=restored||num<activeStep?'completed':(num===activeStep?'active':'upcoming');
    stepEls[i].setAttribute('data-step-state',st);
    if(st==='active')stepEls[i].setAttribute('aria-current','step');else stepEls[i].removeAttribute('aria-current');
    setElText('step-sr-'+num,st==='completed'?d.completedLabel:(st==='upcoming'?d.upcomingLabel:''));
  }
}
function updateEta(){
  if(!etaCard)return;
  if(state==='restored'){stopTimer();etaCard.setAttribute('data-eta-mode','hidden');return;}
  if(!endIso||!isFinite(Date.parse(endIso))){stopTimer();etaCard.setAttribute('data-eta-mode','no-eta');return;}
  var rem=Date.parse(endIso)-Date.now();
  if(rem<=0){stopTimer();etaCard.setAttribute('data-eta-mode','overrun');return;}
  etaCard.setAttribute('data-eta-mode','countdown');
  var sec=Math.ceil(rem/1000);var h=Math.floor(sec/3600);var m=Math.floor((sec%3600)/60);var s=sec%60;
  var pad=function(n){return n<10?'0'+n:String(n);};
  if(etaDigits)etaDigits.textContent=pad(h)+' : '+pad(m)+' : '+pad(s);
  if(etaFinish)etaFinish.textContent=fmt(I18N[lang].etaFinishAt,{eta:formatEtaDate(endIso)});
  if(!timer){timer=setInterval(updateEta,1000);}
}
function applyLang(next){
  lang=next==='en'?'en':'vi';
  var d=I18N[lang];
  document.documentElement.lang=lang;
  document.title=fmt(state==='restored'?d.titleRestored:d.title,{brand:CFG.appName});
  var sw=document.getElementById('lang-switch');if(sw)sw.setAttribute('aria-label',d.langLabel);
  for(var i=0;i<langBtns.length;i++){langBtns[i].setAttribute('aria-pressed',langBtns[i].getAttribute('data-lang')===lang?'true':'false');}
  if(statusText)statusText.textContent=state==='restored'?d.statusRestored:d.statusMaint;
  setElText('hero-headline',d.headline);
  var customBody=lang==='en'?CFG.messageEn:CFG.messageVi;
  setElText('hero-body',customBody||d.body);
  setElText('eta-label',d.etaLabel);setElText('eta-no-title',d.noEtaTitle);setElText('eta-no-desc',d.noEtaDesc);
  setElText('eta-over-title',d.overrunTitle);setElText('eta-over-desc',d.overrunDesc);
  var stNav=document.getElementById('stepper-nav');if(stNav)stNav.setAttribute('aria-label',d.stepperLabel);
  for(var j=0;j<4;j++){setElText('step-label-'+(j+1),d.steps[j]);var b=document.getElementById('step-badge-'+(j+1));if(b)b.textContent=d.activeBadge;}
  if(checkLabel)checkLabel.textContent=state==='checking'?d.checking:d.check;
  syncRestoredText();
  setElText('signin-label',d.signIn);setElText('support-prefix',d.supportPrefix);setElText('support-link',d.supportLink);
  updateSteps();updateEta();
}
function setUiState(next,msg){
  state=next;if(card)card.setAttribute('data-state',next);
  var d=I18N[lang];
  if(checkBtn){checkBtn.disabled=next==='checking';checkBtn.setAttribute('aria-busy',next==='checking'?'true':'false');}
  if(checkLabel)checkLabel.textContent=next==='checking'?d.checking:d.check;
  if(statusText)statusText.textContent=next==='restored'?d.statusRestored:d.statusMaint;
  document.title=fmt(next==='restored'?d.titleRestored:d.title,{brand:CFG.appName});
  if(feedbackRegion){feedbackRegion.textContent='';if(msg){var p=document.createElement('p');p.className='feedback-text';p.textContent=msg;feedbackRegion.appendChild(p);}}
  syncRestoredText();updateSteps();updateEta();
}
for(var k=0;k<langBtns.length;k++){
  langBtns[k].addEventListener('click',function(ev){
    var chosen=ev.currentTarget.getAttribute('data-lang');
    try{window.localStorage.setItem('locale',chosen);}catch(_e){}
    applyLang(chosen);
  });
}
if(checkBtn){
  checkBtn.addEventListener('click',function(){
    if(state==='checking')return;
    setUiState('checking','');
    if(window.location.protocol==='file:'){
      setUiState('still_maintenance',I18N[lang].fileReload);
      setTimeout(function(){window.location.reload();},300);
      return;
    }
    var ctrl=typeof AbortController!=='undefined'?new AbortController():null;
    var to=ctrl?setTimeout(function(){ctrl.abort();},5000):null;
    fetch('/_maintenance/status',{cache:'no-store',headers:{Accept:'application/json'},signal:ctrl?ctrl.signal:undefined})
      .then(function(r){return r.ok?r.json().catch(function(){return null;}):null;})
      .then(function(data){
        if(to)clearTimeout(to);
        if(data&&data.maintenance===false){setUiState('restored','');return;}
        if(data&&typeof data.step==='number')activeStep=Math.min(4,Math.max(1,data.step));
        if(data&&data.estimatedEndTime!==undefined)endIso=data.estimatedEndTime||null;
        setUiState('still_maintenance',fmt(I18N[lang].stillMaint,{time:formatNow()}));
      })
      .catch(function(){
        if(to)clearTimeout(to);
        setUiState('still_maintenance',fmt(I18N[lang].networkFallback,{time:formatNow()}));
      });
  });
}
applyLang(lang);
})();`
}
