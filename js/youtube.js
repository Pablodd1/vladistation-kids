/* YouTube IFrame API — app-controlled play/pause, hard timer enforcement */
let ytPlayer = null, ytReady = null;

function loadYTApi() {
  if (window.YT && YT.Player) return Promise.resolve();
  return new Promise(res => {
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
    window.onYouTubeIframeAPIReady = res;
  });
}

function extractVideoId(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

async function createPlayer(videoId, onEnd) {
  await loadYTApi();
  document.getElementById("yt-player").innerHTML = "";
  ytReady = new Promise(res => {
    ytPlayer = new YT.Player("yt-player", {
      videoId,
      playerVars: { autoplay: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => res(ytPlayer),
        onStateChange: e => { if (e.data === YT.PlayerState.ENDED && onEnd) onEnd(); }
      }
    });
  });
  return ytReady;
}

function hardPause() { if (ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo(); }
function playReward() { if (ytPlayer && ytPlayer.playVideo) ytPlayer.playVideo(); }
