(() => {
  const formatTime=value=>{
    if(!Number.isFinite(value)||value<0)return '--:--';
    const seconds=Math.floor(value);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  };
  document.querySelectorAll('video').forEach(video=>{
    const player=document.createElement('div');
    player.className='video-player';
    player.setAttribute('role','group');
    player.setAttribute('aria-label',video.getAttribute('aria-label')||'Video player');
    video.before(player);
    player.append(video);
    video.controls=false;
    video.defaultMuted=true;
    video.muted=true;
    video.volume=0;
    video.disablePictureInPicture=true;
    video.disableRemotePlayback=true;
    const controls=document.createElement('div');
    controls.className='video-controls';
    controls.innerHTML='<button class="video-toggle" type="button" aria-label="Play video" title="Play"><svg class="play-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.5Z"></path></svg><svg class="pause-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zm8 0h4v16h-4z"></path></svg></button><span class="video-time">0:00 / --:--</span><input class="video-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Seek video" disabled><button class="video-fullscreen" type="button" aria-label="Enter fullscreen" title="Fullscreen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"></path></svg></button>';
    player.append(controls);
    const toggle=controls.querySelector('.video-toggle');
    const time=controls.querySelector('.video-time');
    const seek=controls.querySelector('.video-seek');
    const fullscreen=controls.querySelector('.video-fullscreen');
    let hideTimer=0;
    let dragging=false;
    let keyboardFocus=false;
    let pointerFocus=false;
    let revealOnly=false;
    let seekTarget=null;
    let seekRevision=0;
    let seeking=false;
    let resumeAfterSeek=false;
    let knownDuration=NaN;
    let seekError='';
    let seekSourcePromise=null;
    let localSource='';
    const originalSource=video.currentSrc||video.querySelector('source')?.src||video.src;
    const isPlaying=()=>seekTarget!==null?resumeAfterSeek:!video.paused&&!video.ended&&!video.error;
    const scheduleHide=(delay=1800)=>{
      clearTimeout(hideTimer);
      if(!isPlaying()||dragging||keyboardFocus||seekTarget!==null)return;
      hideTimer=setTimeout(()=>{
        if(isPlaying()&&!dragging&&!keyboardFocus&&seekTarget===null)player.classList.add('controls-hidden');
      },delay);
    };
    const showControls=()=>{
      player.classList.remove('controls-hidden');
      scheduleHide();
    };
    player.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')showControls()});
    player.addEventListener('pointermove',showControls);
    player.addEventListener('pointerleave',()=>scheduleHide(250));
    player.addEventListener('pointerdown',event=>{
      pointerFocus=true;
      keyboardFocus=false;
      revealOnly=event.pointerType==='touch'&&event.target===video&&isPlaying()&&player.classList.contains('controls-hidden');
      if(event.target===seek)dragging=true;
      showControls();
    });
    const releasePointer=()=>{
      if(!pointerFocus&&!dragging)return;
      pointerFocus=false;
      dragging=false;
      keyboardFocus=false;
      commitSeek();
      showControls();
    };
    window.addEventListener('pointerup',releasePointer,true);
    window.addEventListener('pointercancel',releasePointer,true);
    seek.addEventListener('lostpointercapture',releasePointer);
    player.addEventListener('keydown',()=>{
      pointerFocus=false;
      keyboardFocus=true;
      showControls();
    });
    controls.addEventListener('focusin',event=>{
      if(!pointerFocus&&event.target.matches(':focus-visible'))keyboardFocus=true;
      showControls();
    });
    controls.addEventListener('focusout',event=>{
      if(!controls.contains(event.relatedTarget))keyboardFocus=false;
      showControls();
    });
    ['play','pause','ended','emptied','error'].forEach(event=>video.addEventListener(event,showControls));
    const sync=()=>{
      if(Number.isFinite(video.duration)&&video.duration>0)knownDuration=video.duration;
      const duration=knownDuration;
      const ready=Number.isFinite(duration)&&duration>0;
      const current=seekTarget===null?video.currentTime:seekTarget;
      const playing=isPlaying();
      player.classList.toggle('is-playing',playing);
      toggle.setAttribute('aria-label',playing?'Pause video':'Play video');
      toggle.title=playing?'Pause':'Play';
      time.textContent=seekError?'Seek failed':formatTime(current)+' / '+formatTime(duration);
      time.title=seekError;
      seek.disabled=!ready;
      if(!dragging)seek.value=ready?String(Math.round(1000*current/duration)):'0';
      seek.setAttribute('aria-valuetext',ready?formatTime(current)+' of '+formatTime(duration):'Video not loaded');
      seek.setAttribute('aria-invalid',seekError?'true':'false');
      seek.style.setProperty('--seek-progress',seek.value/10+'%');
    };
    const togglePlayback=async()=>{
      seekError='';
      if(seekTarget!==null){
        resumeAfterSeek=!resumeAfterSeek;
        sync();
        showControls();
        return;
      }
      if(video.paused||video.ended){
        try{await video.play()}catch{sync()}
      }else video.pause();
    };
    toggle.addEventListener('click',togglePlayback);
    video.addEventListener('click',()=>{
      if(revealOnly){revealOnly=false;showControls();return}
      togglePlayback();
    });
    video.addEventListener('volumechange',()=>{
      if(!video.muted)video.muted=true;
      if(video.volume!==0)video.volume=0;
    });
    ['loadedmetadata','durationchange','timeupdate','play','pause','ended','emptied','error'].forEach(event=>video.addEventListener(event,sync));
    const mediaReady=(event,action,ready)=>new Promise((resolve,reject)=>{
      const finish=error=>{
        clearTimeout(timer);
        video.removeEventListener(event,success);
        video.removeEventListener('error',failure);
        if(error)reject(error);else resolve();
      };
      const success=()=>finish();
      const failure=()=>finish(new Error('The video could not be loaded.'));
      const timer=setTimeout(()=>finish(new Error('The video took too long to respond.')),30000);
      video.addEventListener(event,success);
      video.addEventListener('error',failure);
      try{
        action();
        if(ready())finish();
      }catch(error){finish(error)}
    });
    const prepareSeekSource=()=>{
      if(localSource||!/^https?:/.test(originalSource))return Promise.resolve();
      const duration=knownDuration;
      for(let i=0;i<video.buffered.length;i++){
        if(video.buffered.start(i)<=0.05&&video.buffered.end(i)>=duration-0.05)return Promise.resolve();
      }
      if(seekSourcePromise)return seekSourcePromise;
      seekSourcePromise=(async()=>{
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),90000);
        try{
          const response=await fetch(originalSource,{cache:'no-store',headers:{Range:'bytes=0-0'},signal:controller.signal});
          if(response.status===206){controller.abort();return}
          if(response.status!==200)throw new Error('The video request failed ('+response.status+').');
          const blob=await response.blob();
          if(!blob.size)throw new Error('The video file is empty.');
          localSource=URL.createObjectURL(blob);
          video.autoplay=false;
          try{
            await mediaReady('loadedmetadata',()=>{video.src=localSource;video.load()},()=>video.readyState>=1);
          }catch(error){
            URL.revokeObjectURL(localSource);
            localSource='';
            video.src=originalSource;
            video.load();
            throw error;
          }
        }finally{clearTimeout(timer)}
      })().catch(error=>{seekSourcePromise=null;throw error});
      return seekSourcePromise;
    };
    const reportSeekError=error=>{
      seekError='Unable to seek. Please try again.';
      console.error('Unable to seek video:',error);
      sync();
      showControls();
    };
    const finishSeek=()=>{
      const resume=resumeAfterSeek;
      seekTarget=null;
      if(resume){
        const playback=video.play();
        if(playback)playback.catch(error=>{if(seekTarget===null&&error.name!=='AbortError')reportSeekError(error)});
      }else video.pause();
    };
    const commitSeek=async()=>{
      if(seeking||seekTarget===null)return;
      seeking=true;
      try{
        await prepareSeekSource();
        while(seekTarget!==null){
          const revision=seekRevision;
          const target=Math.max(0,Math.min(seekTarget,knownDuration-0.001));
          await mediaReady('seeked',()=>{video.currentTime=target},()=>!video.seeking&&Math.abs(video.currentTime-target)<0.05);
          if(revision!==seekRevision)continue;
          if(!dragging)finishSeek();
          break;
        }
      }catch(error){
        finishSeek();
        reportSeekError(error);
      }finally{
        seeking=false;
        sync();
        showControls();
      }
    };
    seek.addEventListener('input',()=>{
      if(!Number.isFinite(knownDuration)||knownDuration<=0)return;
      const target=Number(seek.value)*knownDuration/1000;
      if(seekTarget===null){
        resumeAfterSeek=!video.paused&&!video.ended;
        video.pause();
      }
      seekError='';
      seekTarget=target;
      seekRevision++;
      sync();
      showControls();
      if(!dragging)commitSeek();
    });
    seek.addEventListener('change',()=>{dragging=false;commitSeek();showControls()});
    const requestFullscreen=player.requestFullscreen||player.webkitRequestFullscreen;
    fullscreen.hidden=!requestFullscreen;
    const syncFullscreen=()=>{
      const active=(document.fullscreenElement||document.webkitFullscreenElement)===player;
      player.classList.toggle('is-fullscreen',active);
      fullscreen.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
      fullscreen.title=active?'Exit fullscreen':'Fullscreen';
      showControls();
    };
    fullscreen.addEventListener('click',async()=>{
      try{
        if((document.fullscreenElement||document.webkitFullscreenElement)===player){
          const exitFullscreen=document.exitFullscreen||document.webkitExitFullscreen;
          if(exitFullscreen)await exitFullscreen.call(document);
        }else if(requestFullscreen)await requestFullscreen.call(player);
      }catch{syncFullscreen()}
    });
    document.addEventListener('fullscreenchange',syncFullscreen);
    document.addEventListener('webkitfullscreenchange',syncFullscreen);
    sync();
    showControls();
  });
  const dialog=document.querySelector('#zoom-dialog');
  const full=dialog?.querySelector('img');
  const description=dialog?.querySelector('.zoom-description');
  document.querySelectorAll('[data-zoom]').forEach(b=>b.addEventListener('click',()=>{
    if(!dialog?.showModal)return;
    full.src=b.dataset.zoom; full.alt=b.dataset.zoomAlt;
    description.textContent=b.dataset.zoomAlt;
    dialog.showModal();
  }));
  dialog?.querySelector('.dialog-close')?.addEventListener('click',()=>dialog.close());
  dialog?.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  const nav=[...document.querySelectorAll('.site-nav nav a')];
  const progress=document.querySelector('#scroll-progress');
  let scheduled=false;
  function update(){
    scheduled=false;
    const max=document.documentElement.scrollHeight-innerHeight;
    if(progress)progress.style.width=(max>0?100*scrollY/max:0)+'%';
    let current='';
    for(const a of nav){const el=document.querySelector(a.getAttribute('href'));if(el&&el.getBoundingClientRect().top<innerHeight*.35)current=a.getAttribute('href')}
    for(const a of nav)a.classList.toggle('is-active',a.getAttribute('href')===current);
  }
  addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update)}},{passive:true});
  addEventListener('resize',update,{passive:true});update();

  if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const obs=new IntersectionObserver(entries=>entries.forEach(e=>{
      if(e.isIntersecting){e.target.classList.add('is-visible');obs.unobserve(e.target)}
    }),{threshold:0.04,rootMargin:'0px 0px -20px 0px'});
    const items=document.querySelectorAll('.reveal');items.forEach(el=>obs.observe(el));
    document.documentElement.classList.add('js-motion');
  }
})();
