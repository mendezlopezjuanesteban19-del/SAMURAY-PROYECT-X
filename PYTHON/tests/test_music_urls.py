import unittest

from fastapi import HTTPException

from main import _validar_url_musica


class MusicUrlValidationTests(unittest.TestCase):
    def test_spotify_track_url_is_normalized(self):
        track_id = "4uLU6hMCjMI75M1A2tKUQC"
        result = _validar_url_musica(
            f"https://open.spotify.com/intl-es/track/{track_id}?si=shared"
        )

        self.assertEqual(
            result,
            (f"https://open.spotify.com/track/{track_id}", "audio/spotify"),
        )

    def test_spotify_embed_track_url_is_accepted(self):
        track_id = "4uLU6hMCjMI75M1A2tKUQC"

        self.assertEqual(
            _validar_url_musica(f"https://open.spotify.com/embed/track/{track_id}"),
            (f"https://open.spotify.com/track/{track_id}", "audio/spotify"),
        )

    def test_spotify_playlist_is_rejected_for_track_entry(self):
        with self.assertRaises(HTTPException) as error:
            _validar_url_musica(
                "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"
            )

        self.assertEqual(error.exception.status_code, 400)

    def test_youtube_video_support_remains_available(self):
        self.assertEqual(
            _validar_url_musica("https://youtu.be/dQw4w9WgXcQ"),
            ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "video/youtube"),
        )

    def test_direct_mp3_support_remains_available(self):
        url = "https://example.com/audio/song.mp3"

        self.assertEqual(_validar_url_musica(url), (url, "audio/mpeg"))


if __name__ == "__main__":
    unittest.main()
