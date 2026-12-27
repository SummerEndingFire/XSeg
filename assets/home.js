/* This page shows only the publication metadata and two links.
   Old chapter bookmarks open at their corresponding place in the reader. */
(() => {
  const $=id=>document.getElementById(id)
  const lang=$('homeLang'),enter=$('enter'),offline=!!$('offlineReader')
  const english=()=>document.documentElement.lang==='en'
  const readerBase=enter.getAttribute('href')
  const readerURL=()=> english()?readerBase:readerBase+(readerBase.includes('?')?'&':'?')+'lang=zh'
  function showLanguage(en){
    document.documentElement.lang=en?'en':'zh'
    lang.title=en?'中文':'English'
    lang.setAttribute('aria-label',en?'切换到中文':'Switch to English')
    document.title=en?'XSeg · X-ray Contraband Segmentation Benchmark | CVPR 2026':'XSeg · X 射线违禁品分割基准 | CVPR 2026'
    enter.href=offline?'#dataset':readerURL()
  }
  function route(){
    if(offline)return
    if(/^#(dataset|method|lab|results|cite|lettering)$/.test(location.hash)){
      location.replace(readerURL()+location.hash)
    }
  }
  showLanguage(new URLSearchParams(location.search).get('lang')!=='zh')
  lang.addEventListener('click',()=>{
    showLanguage(!english())
    if(!offline){
      try{
        const u=new URL(location.href)
        if(english())u.searchParams.delete('lang')
        else u.searchParams.set('lang','zh')
        history.replaceState(null,'',u.href)
      }catch{}
    }
  })
  window.addEventListener('hashchange',route)
  route()
  if(offline)window.refreshHome=()=>showLanguage(english())
})()
