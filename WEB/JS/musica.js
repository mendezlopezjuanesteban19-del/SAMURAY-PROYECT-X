/**
 * Biblioteca personal y reproductor de música para la ventana persistente.
 * Requiere auth.js y una cuenta autenticada.
 */

document.addEventListener('DOMContentLoaded', () => {
    const usuario = protegerPagina();
    if (!usuario) return;

    const audio = document.getElementById('music-audio');
    const video = document.getElementById('music-video');
    const youtubeContainer = document.getElementById('music-youtube-container');
    const youtubeOpenLink = document.getElementById('music-youtube-open');
    const spotifyContainer = document.getElementById('music-spotify-container');
    const spotifyOpenLink = document.getElementById('music-spotify-open');
    const form = document.getElementById('music-form');
    const sourceType = document.getElementById('music-source-type');
    const urlFields = document.getElementById('music-url-fields');
    const fileFields = document.getElementById('music-file-fields');
    const urlInput = document.getElementById('music-url');
    const fileInput = document.getElementById('music-file');
    const library = document.getElementById('music-library');
    const playlistSelect = document.getElementById('playlist-select');
    const message = document.getElementById('music-message');
    const volumeInput = document.getElementById('music-volume');
    const volumeValue = document.getElementById('music-volume-value');
    const playerKey = `samuray-music-volume-${usuario.id}`;

    let songs = [];
    let playlists = [];
    let queue = [];
    let currentSong = null;
    let activeMedia = null;
    let youtubePlayer = null;
    let youtubePlayerReady = false;
    let youtubeApiPromise = null;
    let spotifyController = null;
    let spotifyControllerReady = false;
    let spotifyIsPaused = true;
    let spotifyApi = null;
    let spotifyApiPromise = null;
    let objectUrl = null;
    let mediaLoadId = 0;
    let previousVolume = 0.15;

    function showMessage(text) {
        message.textContent = text;
    }

    function loadYouTubeApi() {
        if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
        if (youtubeApiPromise) return youtubeApiPromise;

        youtubeApiPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://www.youtube.com/iframe_api';
            script.async = true;
            window.onYouTubeIframeAPIReady = () => resolve(window.YT);
            script.onerror = () => {
                youtubeApiPromise = null;
                reject(new Error('No se pudo cargar el reproductor oficial de YouTube.'));
            };
            document.head.appendChild(script);
        });
        return youtubeApiPromise;
    }

    function loadSpotifyApi() {
        if (spotifyApi) return Promise.resolve(spotifyApi);
        if (spotifyApiPromise) return spotifyApiPromise;

        spotifyApiPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            const timeout = window.setTimeout(() => {
                spotifyApiPromise = null;
                reject(new Error('Spotify tardó demasiado en cargar su reproductor oficial.'));
            }, 15000);
            script.src = 'https://open.spotify.com/embed/iframe-api/v1';
            script.async = true;
            script.onerror = () => {
                window.clearTimeout(timeout);
                spotifyApiPromise = null;
                reject(new Error('No se pudo cargar el reproductor oficial de Spotify.'));
            };
            window.onSpotifyIframeApiReady = api => {
                window.clearTimeout(timeout);
                spotifyApi = api;
                resolve(api);
            };
            document.head.appendChild(script);
        });
        return spotifyApiPromise;
    }

    function extractYouTubeVideoId(url) {
        try {
            const parsedUrl = new URL(url);
            const validHosts = new Set([
                'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
                'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'
            ]);
            if (!validHosts.has(parsedUrl.hostname.toLowerCase())) return null;

            const parts = parsedUrl.pathname.split('/').filter(Boolean);
            const videoId = parsedUrl.searchParams.get('v') || parts[parts.length - 1] || '';
            return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
        } catch {
            return null;
        }
    }

    function isYouTubeSong(song) {
        return song.tipo_mime === 'video/youtube' || Boolean(extractYouTubeVideoId(song.url_audio || ''));
    }

    function extractSpotifyTrackId(url) {
        try {
            const parsedUrl = new URL(url);
            if (!['open.spotify.com', 'play.spotify.com'].includes(parsedUrl.hostname.toLowerCase())) return null;
            const parts = parsedUrl.pathname.split('/').filter(Boolean);
            if (parts[0] && parts[0].toLowerCase().startsWith('intl-')) parts.shift();
            if (parts[0] && parts[0].toLowerCase() === 'embed') parts.shift();
            if (parts.length !== 2 || parts[0].toLowerCase() !== 'track') return null;
            return /^[A-Za-z0-9]{22}$/.test(parts[1]) ? parts[1] : null;
        } catch {
            return null;
        }
    }

    function isSpotifySong(song) {
        return song.tipo_mime === 'audio/spotify' || Boolean(extractSpotifyTrackId(song.url_audio || ''));
    }

    function resetYouTubePlayer() {
        youtubePlayerReady = false;
        if (youtubePlayer) {
            youtubePlayer.destroy();
            youtubePlayer = null;
        }
        const mount = document.createElement('div');
        mount.id = 'music-youtube-player';
        youtubeContainer.replaceChildren(mount);
        youtubeOpenLink.hidden = true;
        youtubeOpenLink.removeAttribute('href');
    }

    function resetSpotifyPlayer() {
        spotifyControllerReady = false;
        spotifyIsPaused = true;
        if (spotifyController) {
            spotifyController.destroy();
            spotifyController = null;
        }
        const oldMount = document.getElementById('music-spotify-player');
        if (oldMount) oldMount.remove();
        const mount = document.createElement('div');
        mount.id = 'music-spotify-player';
        spotifyContainer.insertBefore(mount, spotifyOpenLink);
        spotifyContainer.hidden = true;
        spotifyOpenLink.hidden = true;
    }

    function setVolumeControlsEnabled(enabled) {
        volumeInput.disabled = !enabled;
        document.getElementById('music-mute').disabled = !enabled;
        document.getElementById('music-volume-help').hidden = enabled;
    }

    async function playYouTubeSong(song, requestId) {
        const YT = await loadYouTubeApi();
        if (requestId !== mediaLoadId) return;

        youtubeContainer.hidden = false;
        const videoId = extractYouTubeVideoId(song.url_audio);
        if (!videoId) throw new Error('El enlace guardado no contiene un video de YouTube válido.');
        youtubeOpenLink.href = `https://www.youtube.com/watch?v=${videoId}`;
        youtubeOpenLink.hidden = false;
        youtubePlayer = new YT.Player('music-youtube-player', {
            width: '100%',
            height: '100%',
            videoId,
            playerVars: {
                autoplay: 0,
                controls: 1,
                enablejsapi: 1,
                origin: window.location.origin,
                playsinline: 1
            },
            events: {
                onReady: event => {
                    if (requestId !== mediaLoadId) {
                        event.target.destroy();
                        return;
                    }
                    youtubePlayerReady = true;
                    updateVolume(volumeInput.value);
                    showMessage('Video de YouTube listo. Pulsa Reproducir para iniciar.');
                },
                onStateChange: event => {
                    if (requestId !== mediaLoadId) return;
                    if (event.data === YT.PlayerState.PLAYING) {
                        document.getElementById('music-play').textContent = 'Pausar';
                    } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
                        document.getElementById('music-play').textContent = 'Reproducir';
                    }
                    if (event.data === YT.PlayerState.ENDED) playRelative(1);
                },
                onAutoplayBlocked: () => {
                    if (requestId === mediaLoadId) {
                        showMessage('El navegador bloqueó el inicio automático. Pulsa reproducir en el video de YouTube.');
                    }
                },
                onError: event => {
                    if (requestId === mediaLoadId) {
                        document.getElementById('music-play').textContent = 'Reproducir';
                        if (event.data === 100) {
                            showMessage('YouTube indica que el video es privado, fue eliminado o no está disponible en tu región. Prueba abrirlo en YouTube o agrega otro enlace.');
                        } else if (event.data === 101 || event.data === 150) {
                            showMessage('El propietario del video no permite reproducirlo dentro de otras páginas. Puedes intentar abrirlo directamente en YouTube.');
                        } else {
                            showMessage('YouTube no pudo reproducir este video aquí. Prueba abrirlo en YouTube o agrega un MP3/MP4.');
                        }
                    }
                }
            }
        });
    }

    async function loadSpotifySong(song, requestId) {
        const trackId = extractSpotifyTrackId(song.url_audio || '');
        if (!trackId) throw new Error('El enlace guardado no contiene una canción válida de Spotify.');

        spotifyContainer.hidden = false;
        spotifyOpenLink.href = `https://open.spotify.com/track/${trackId}`;
        spotifyOpenLink.hidden = false;
        const api = await loadSpotifyApi();
        if (requestId !== mediaLoadId) return;

        const mount = document.getElementById('music-spotify-player');
        await new Promise((resolve, reject) => {
            const timeout = window.setTimeout(() => {
                reject(new Error('Spotify no respondió. Puedes abrir la canción desde el enlace oficial.'));
            }, 15000);
            api.createController(mount, {
                uri: `spotify:track:${trackId}`,
                width: 560,
                height: 152
            }, controller => {
                if (requestId !== mediaLoadId) {
                    window.clearTimeout(timeout);
                    controller.destroy();
                    resolve();
                    return;
                }
                spotifyController = controller;
                spotifyIsPaused = true;
                controller.addListener('ready', () => {
                    if (requestId !== mediaLoadId) return;
                    window.clearTimeout(timeout);
                    spotifyControllerReady = true;
                    showMessage('Canción de Spotify lista. Pulsa Reproducir o usa los controles oficiales.');
                    resolve();
                });
                controller.addListener('playback_update', event => {
                    if (requestId !== mediaLoadId) return;
                    spotifyIsPaused = event.data.isPaused;
                    document.getElementById('music-play').textContent =
                        spotifyIsPaused ? 'Reproducir' : 'Pausar';
                });
            });
        });
    }

    async function readJson(response, defaultMessage) {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const detail = typeof data.detail === 'string' ? data.detail : defaultMessage;
            throw new Error(detail);
        }
        return data;
    }

    async function sendFormData(url, data) {
        const response = await fetch(url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${obtenerToken()}` },
            body: data
        });
        if (response.status === 401) {
            await alertaInfo('Sesión expirada', 'Inicia sesión nuevamente para subir música.');
            cerrarSesionGlobal();
            throw new Error('Sesión expirada.');
        }
        return readJson(response, `Error HTTP ${response.status}`);
    }

    function updateVolume(value) {
        const volume = Math.max(0, Math.min(1, Number(value)));
        audio.volume = volume;
        video.volume = volume;
        if (youtubePlayerReady && youtubePlayer) {
            if (volume === 0) {
                youtubePlayer.mute();
            } else {
                youtubePlayer.unMute();
                youtubePlayer.setVolume(Math.round(volume * 100));
            }
        }
        volumeInput.value = String(volume);
        volumeValue.textContent = `${Math.round(volume * 100)}%`;
        localStorage.setItem(playerKey, String(volume));
        document.getElementById('music-mute').setAttribute('aria-pressed', String(volume === 0));
        document.getElementById('music-mute').textContent = volume === 0 ? 'Activar sonido' : 'Silenciar';
    }

    function releaseObjectUrl() {
        if (!objectUrl) return;
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
    }

    function stopMedia() {
        audio.pause();
        video.pause();
        resetYouTubePlayer();
        resetSpotifyPlayer();
        audio.removeAttribute('src');
        video.removeAttribute('src');
        audio.load();
        video.load();
        video.hidden = true;
        youtubeContainer.hidden = true;
        activeMedia = null;
        releaseObjectUrl();
    }

    function currentQueue() {
        if (!playlistSelect.value) return songs;
        return queue;
    }

    async function playSong(song) {
        const requestId = ++mediaLoadId;
        showMessage('');
        setVolumeControlsEnabled(!isSpotifySong(song));
        document.getElementById('music-now-playing').textContent =
            `${song.titulo}${song.artista ? ` — ${song.artista}` : ''}`;
        stopMedia();

        let source;
        try {
            if (isSpotifySong(song)) {
                await loadSpotifySong(song, requestId);
                return;
            }
            if (isYouTubeSong(song)) {
                await playYouTubeSong(song, requestId);
                return;
            }

            if (song.origen === 'archivo') {
                const response = await fetchConAuth(`${AUTH_API_BASE}/musica/canciones/${song.id}/archivo`);
                const blob = await response.blob();
                if (requestId !== mediaLoadId) return;
                objectUrl = URL.createObjectURL(blob);
                source = objectUrl;
            } else {
                source = song.url_audio;
            }

            if (requestId !== mediaLoadId) {
                releaseObjectUrl();
                return;
            }

            const isVideo = song.tipo_mime === 'video/mp4';
            activeMedia = isVideo ? video : audio;
            activeMedia.volume = Number(volumeInput.value);
            audio.removeAttribute('src');
            video.removeAttribute('src');
            video.hidden = !isVideo;
            activeMedia.src = source;
            activeMedia.load();
            await activeMedia.play();
            document.getElementById('music-play').textContent = 'Pausar';
        } catch (error) {
            if (requestId !== mediaLoadId) return;
            const playbackBlocked = error.name === 'NotAllowedError';
            if (activeMedia && !playbackBlocked) {
                activeMedia.pause();
                activeMedia.removeAttribute('src');
                activeMedia.load();
                activeMedia = null;
            }
            document.getElementById('music-play').textContent = 'Reproducir';
            if (playbackBlocked) {
                showMessage('El navegador bloqueó el inicio automático. Pulsa Reproducir otra vez para iniciar la canción.');
                return;
            }
            releaseObjectUrl();
            const detail = error.name === 'NotSupportedError'
                ? 'El navegador no reconoce el formato. Usa un enlace directo MP3/MP4 o el reproductor oficial de YouTube/Spotify.'
                : error.message || 'verifica el enlace e inténtalo de nuevo.';
            showMessage(`No se pudo reproducir esta canción: ${detail}`);
        }
    }

    async function playRelative(offset) {
        const activeQueue = currentQueue();
        if (!activeQueue.length) {
            showMessage('Agrega canciones o selecciona una playlist para reproducir.');
            return;
        }
        let index = activeQueue.findIndex(song => song.id === (currentSong && currentSong.id));
        if (index < 0) index = offset > 0 ? -1 : 0;
        const nextIndex = (index + offset + activeQueue.length) % activeQueue.length;
        currentSong = activeQueue[nextIndex];
        await playSong(currentSong);
    }

    function makeButton(text, className, handler, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        if (className) button.className = className;
        if (label) button.setAttribute('aria-label', label);
        button.addEventListener('click', handler);
        return button;
    }

    function renderLibrary() {
        library.replaceChildren();
        if (!songs.length) {
            const empty = document.createElement('li');
            empty.textContent = 'Aún no has agregado canciones.';
            library.appendChild(empty);
            return;
        }

        songs.forEach(song => {
            const item = document.createElement('li');
            item.className = 'music-track';
            const info = document.createElement('div');
            info.className = 'music-track-info';
            const title = document.createElement('strong');
            title.textContent = song.titulo;
            const detail = document.createElement('div');
            const formato = isSpotifySong(song)
                ? 'Spotify'
                : isYouTubeSong(song)
                ? 'YouTube'
                : song.tipo_mime === 'video/mp4' ? 'MP4' : 'MP3';
            detail.textContent = `${song.artista || 'Artista desconocido'} · ${formato}`;
            info.append(title, detail);

            const actions = document.createElement('div');
            actions.className = 'music-track-actions';
            actions.appendChild(makeButton(
                'Reproducir',
                '',
                async () => {
                    if (playlistSelect.value && !queue.some(track => track.id === song.id)) {
                        queue = [song, ...queue];
                    }
                    currentSong = song;
                    await playSong(song);
                }
            ));

            actions.appendChild(makeButton(
                song.favorita ? 'Quitar favorito' : 'Favorito',
                'secondary',
                () => cambiarFavorito(song)
            ));

            const selectedPlaylist = playlists.find(item => String(item.id) === playlistSelect.value);
            const alreadyInPlaylist = queue.some(track => track.id === song.id);
            if (selectedPlaylist) {
                actions.appendChild(makeButton(
                    alreadyInPlaylist ? 'Quitar de playlist' : 'Agregar a playlist',
                    'secondary',
                    () => alreadyInPlaylist
                        ? quitarDePlaylist(selectedPlaylist.id, song.id)
                        : agregarAPlaylist(selectedPlaylist.id, song.id)
                ));
            }

            actions.appendChild(makeButton(
                'Eliminar',
                'secondary',
                () => eliminarCancion(song.id)
            ));
            item.append(info, actions);
            library.appendChild(item);
        });
    }

    async function loadSongs() {
        const response = await fetchConAuth(`${AUTH_API_BASE}/musica/canciones`);
        songs = await response.json();
        renderLibrary();
    }

    async function loadPlaylists(selectedId = playlistSelect.value) {
        const response = await fetchConAuth(`${AUTH_API_BASE}/musica/playlists`);
        playlists = await response.json();
        playlistSelect.replaceChildren(new Option('Toda mi biblioteca', ''));
        playlists.forEach(playlist => {
            playlistSelect.add(new Option(`${playlist.nombre} (${playlist.cantidad})`, String(playlist.id)));
        });
        playlistSelect.value = playlists.some(playlist => String(playlist.id) === selectedId) ? selectedId : '';
        document.getElementById('playlist-delete').disabled = !playlistSelect.value;
        await loadQueue();
    }

    async function loadQueue() {
        if (!playlistSelect.value) {
            queue = songs;
        } else {
            const response = await fetchConAuth(
                `${AUTH_API_BASE}/musica/playlists/${playlistSelect.value}/canciones`
            );
            queue = await response.json();
        }
        renderLibrary();
    }

    async function refreshLibrary() {
        try {
            await loadSongs();
            await loadPlaylists();
            showMessage('');
        } catch (error) {
            showMessage(error.message || 'No se pudo cargar tu biblioteca.');
        }
    }

    async function cambiarFavorito(song) {
        try {
            const method = song.favorita ? 'DELETE' : 'POST';
            await fetchConAuth(`${AUTH_API_BASE}/musica/canciones/${song.id}/favorita`, { method });
            await loadSongs();
            await loadQueue();
        } catch (error) {
            showMessage(error.message || 'No se pudo actualizar el favorito.');
        }
    }

    async function agregarAPlaylist(playlistId, songId) {
        try {
            await fetchConAuth(`${AUTH_API_BASE}/musica/playlists/${playlistId}/canciones`, {
                method: 'POST',
                body: JSON.stringify({ cancion_id: songId })
            });
            await loadPlaylists(String(playlistId));
        } catch (error) {
            showMessage(error.message || 'No se pudo agregar la canción a la playlist.');
        }
    }

    async function quitarDePlaylist(playlistId, songId) {
        try {
            await fetchConAuth(`${AUTH_API_BASE}/musica/playlists/${playlistId}/canciones/${songId}`, {
                method: 'DELETE'
            });
            await loadPlaylists(String(playlistId));
        } catch (error) {
            showMessage(error.message || 'No se pudo quitar la canción de la playlist.');
        }
    }

    async function eliminarCancion(songId) {
        if (!(await confirmarAccion('¿Eliminar canción?', 'Se quitará de tu biblioteca y de tus playlists.'))) return;
        try {
            await fetchConAuth(`${AUTH_API_BASE}/musica/canciones/${songId}`, { method: 'DELETE' });
            if (currentSong && currentSong.id === songId) {
                stopMedia();
                currentSong = null;
                setVolumeControlsEnabled(true);
                document.getElementById('music-now-playing').textContent = 'Selecciona una canción de tu biblioteca.';
            }
            await refreshLibrary();
        } catch (error) {
            showMessage(error.message || 'No se pudo eliminar la canción.');
        }
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = document.getElementById('music-add');
        button.disabled = true;
        showMessage('');
        try {
            const titulo = document.getElementById('music-title').value.trim();
            const artista = document.getElementById('music-artist').value.trim();
            if (sourceType.value === 'url') {
                await fetchConAuth(`${AUTH_API_BASE}/musica/canciones/url`, {
                    method: 'POST',
                    body: JSON.stringify({
                        titulo,
                        artista: artista || null,
                        url: urlInput.value.trim()
                    })
                });
            } else {
                const archivo = fileInput.files[0];
                if (!archivo) throw new Error('Selecciona un archivo MP3 o MP4.');
                const data = new FormData();
                data.append('titulo', titulo);
                data.append('artista', artista);
                data.append('archivo', archivo);
                await sendFormData(`${AUTH_API_BASE}/musica/canciones/archivo`, data);
            }
            form.reset();
            toggleSourceFields();
            await refreshLibrary();
            showMessage('Canción agregada a tu biblioteca.');
        } catch (error) {
            showMessage(error.message || 'No se pudo agregar la canción.');
        } finally {
            button.disabled = false;
        }
    });

    function toggleSourceFields() {
        const useUrl = sourceType.value === 'url';
        urlFields.hidden = !useUrl;
        fileFields.hidden = useUrl;
        urlInput.required = useUrl;
        fileInput.required = !useUrl;
    }

    document.getElementById('playlist-form').addEventListener('submit', async event => {
        event.preventDefault();
        const name = document.getElementById('playlist-name');
        try {
            const response = await fetchConAuth(`${AUTH_API_BASE}/musica/playlists`, {
                method: 'POST',
                body: JSON.stringify({ nombre: name.value.trim() })
            });
            const playlist = await response.json();
            name.value = '';
            await loadPlaylists(String(playlist.id));
            showMessage('Playlist creada.');
        } catch (error) {
            showMessage(error.message || 'No se pudo crear la playlist.');
        }
    });

    playlistSelect.addEventListener('change', async () => {
        document.getElementById('playlist-delete').disabled = !playlistSelect.value;
        try {
            await loadQueue();
        } catch (error) {
            showMessage(error.message || 'No se pudo cargar la playlist.');
        }
    });

    document.getElementById('playlist-delete').addEventListener('click', async () => {
        if (!playlistSelect.value) return;
        if (!(await confirmarAccion('¿Eliminar playlist?', 'Las canciones seguirán en tu biblioteca.'))) return;
        try {
            await fetchConAuth(`${AUTH_API_BASE}/musica/playlists/${playlistSelect.value}`, { method: 'DELETE' });
            await loadPlaylists('');
            showMessage('Playlist eliminada.');
        } catch (error) {
            showMessage(error.message || 'No se pudo eliminar la playlist.');
        }
    });

    document.getElementById('music-refresh').addEventListener('click', refreshLibrary);
    document.getElementById('music-next').addEventListener('click', () => playRelative(1));
    document.getElementById('music-previous').addEventListener('click', () => playRelative(-1));
    document.getElementById('music-play').addEventListener('click', async () => {
        if (currentSong && isYouTubeSong(currentSong)) {
            if (!youtubePlayerReady || !youtubePlayer) {
                showMessage('El reproductor de YouTube todavía está cargando.');
                return;
            }
            if (youtubePlayer.getPlayerState() === window.YT.PlayerState.PLAYING) {
                youtubePlayer.pauseVideo();
            } else {
                youtubePlayer.playVideo();
            }
            return;
        }
        if (currentSong && isSpotifySong(currentSong)) {
            if (!spotifyControllerReady || !spotifyController) {
                showMessage('El reproductor de Spotify todavía está cargando.');
                return;
            }
            try {
                if (spotifyIsPaused) {
                    await spotifyController.play();
                } else {
                    await spotifyController.pause();
                }
            } catch (error) {
                showMessage(`Spotify no pudo iniciar la canción: ${error.message || 'inténtalo desde los controles oficiales.'}`);
            }
            return;
        }
        if (!activeMedia) {
            if (currentSong) {
                await playSong(currentSong);
            } else {
                await playRelative(1);
            }
            return;
        }
        if (activeMedia.paused) {
            try {
                await activeMedia.play();
                document.getElementById('music-play').textContent = 'Pausar';
                showMessage('');
            } catch (error) {
                showMessage(`No se pudo reanudar la canción: ${error.message}`);
            }
        } else {
            activeMedia.pause();
            document.getElementById('music-play').textContent = 'Reproducir';
        }
    });

    [audio, video].forEach(media => {
        media.addEventListener('play', () => {
            if (activeMedia === media) document.getElementById('music-play').textContent = 'Pausar';
        });
        media.addEventListener('pause', () => {
            if (activeMedia === media) document.getElementById('music-play').textContent = 'Reproducir';
        });
        media.addEventListener('ended', () => playRelative(1));
        media.addEventListener('error', () => {
            if (currentSong) showMessage('El archivo o enlace no se puede reproducir en este navegador.');
        });
    });

    volumeInput.addEventListener('input', () => updateVolume(volumeInput.value));
    document.getElementById('music-mute').addEventListener('click', () => {
        if (Number(volumeInput.value) === 0) {
            updateVolume(previousVolume || 0.15);
        } else {
            previousVolume = Number(volumeInput.value);
            updateVolume(0);
        }
    });
    sourceType.addEventListener('change', toggleSourceFields);

    const savedVolume = Number(localStorage.getItem(playerKey));
    updateVolume(Number.isFinite(savedVolume) ? savedVolume : 0.15);
    toggleSourceFields();
    refreshLibrary();
});