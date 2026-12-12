import { trackInterest, watchProximity } from './proximity.mjs'

const get = id => document.getElementById(id)
const book = get('book')
const feedback = get('feedback')
const pointer = get('pointer')
let stopWatching
let frame
let cued = false

function show({elapsed, distance, trigger}) {
  get('timeMeter').value = elapsed
  get('pathMeter').value = distance
  get('timeText').textContent = (elapsed / 1000).toFixed(1) + ' s'
  get('pathText').textContent = Math.round(distance) + ' px'
  if (trigger) {
    cued = true
    book.classList.add('cued')
    feedback.textContent = 'Cue shown once. Click the book to read a sample.'
  }
}

function resetTrial() {
  cancelAnimationFrame(frame)
  stopWatching?.()
  pointer.hidden = true
  cued = false
  book.classList.remove('cued')
  get('excerpt').hidden = true
  book.setAttribute('aria-expanded','false')
  feedback.textContent = 'Waiting for nearby movement.'
  show({elapsed:0,distance:0})
  stopWatching = watchProximity(book,show)
}
get('restart').onclick = resetTrial
book.onclick = () => {
  stopWatching()
  cancelAnimationFrame(frame)
  pointer.hidden = true
  book.classList.remove('cued')
  const excerpt = get('excerpt')
  excerpt.hidden = !excerpt.hidden
  book.setAttribute('aria-expanded',String(!excerpt.hidden))
  feedback.textContent = cued ? 'Book clicked after the cue.' : 'Book clicked before any cue.'
}
get('simulate').onclick = () => {
  resetTrial()
  stopWatching()
  const tracker = trackInterest()
  const start = performance.now()
  feedback.textContent = 'Simulating a pointer moving around the cover.'
  function step(now) {
    const box = book.getBoundingClientRect()
    const angle = (now-start) / 500
    const x = box.left + box.width/2 + (box.width/2 + 23) * Math.cos(angle)
    const y = box.top + box.height/2 + (box.height/2 + 24) * Math.sin(angle)
    const shelf = get('shelf').getBoundingClientRect()
    pointer.hidden = false
    pointer.style.left = x - shelf.left - 8 + 'px'
    pointer.style.top = y - shelf.top - 8 + 'px'
    const state = tracker.move(x,y,now,box)
    show(state)
    if (state.trigger) pointer.hidden = true
    else frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}
resetTrial()

const startVideo = get('videoStart')
const stopVideo = get('videoStop')
const playback = get('playback')
const save = get('saveVideo')
const message = get('filmStatus')
const formats = ['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp8','video/webm']
const mime = window.MediaRecorder && formats.find(type => MediaRecorder.isTypeSupported(type))
if (!mime || !navigator.mediaDevices?.getDisplayMedia) {
  startVideo.disabled = true
  message.textContent = 'Screen capture is unavailable in this browser. Try a desktop browser on HTTPS or localhost.'
}

startVideo.onclick = async () => {
  startVideo.disabled = true
  let stream
  let timeout
  function release() {
    clearTimeout(timeout)
    stream?.getTracks().forEach(track => track.stop())
    stopVideo.hidden = true
    startVideo.disabled = false
    startVideo.hidden = false
  }
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})
    const recorder = new MediaRecorder(stream,{mimeType:mime})
    const chunks = []
    let failed = false
    const extension = mime.startsWith('video/mp4') ? 'mp4' : 'webm'
    function stop() {
      if (recorder.state !== 'inactive') recorder.stop()
      stream.getTracks().forEach(track => track.stop())
    }
    recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data)
    }
    recorder.onerror = () => {
      failed = true
      message.textContent = 'Video encoding failed. Try a different desktop browser.'
      release()
    }
    recorder.onstop = () => {
      release()
      if (failed) return
      if (!chunks.length) {
        message.textContent = 'No frames recorded. Try a longer recording.'
        return
      }
      if (save.href) URL.revokeObjectURL(save.href)
      const blob = new Blob(chunks,{type:recorder.mimeType || mime})
      save.href = URL.createObjectURL(blob)
      playback.src = save.href
      save.download = 'evodom.' + extension
      save.textContent = 'Download ' + extension.toUpperCase()
      save.hidden = playback.hidden = false
      message.textContent = 'Video ready. Save it before closing the tab.'
    }
    stream.getVideoTracks()[0].onended = stop
    stopVideo.onclick = stop
    recorder.start(1000)
    playback.pause()
    save.hidden = playback.hidden = true
    startVideo.hidden = true
    stopVideo.hidden = false
    message.textContent = 'Recording ' + extension.toUpperCase() + ' · Silent · Stops after 5 minutes'
    timeout = setTimeout(stop,300000)
  } catch (error) {
    release()
    message.textContent = error.name === 'NotAllowedError' ? 'Screen sharing cancelled or denied.' : 'Unable to start screen capture.'
  }
}
