import unittest
from unittest.mock import MagicMock, patch
import os

# Set dummy env var for initialization
os.environ["GEMINI_API_KEY"] = "test-key"

from app.services.asset_studio import AssetStudio

class TestAssetStudio(unittest.TestCase):
    def setUp(self):
        self.studio = AssetStudio()
        # Mock the client
        self.studio.client = MagicMock()

    def test_generate_teaser_uses_omni_and_returns_url(self):
        mock_interaction = MagicMock()
        mock_interaction.id = "int_123"
        mock_interaction.output_video.uri = "https://generativelanguage.googleapis.com/v1beta/files/abc"
        self.studio.client.interactions.create.return_value = mock_interaction
        self.studio.client.files.download.return_value = b"video-bytes"

        with patch.object(self.studio, "_upload_video_bytes", return_value="https://storage/teaser.mp4") as upload:
            url = self.studio.generate_teaser("test prompt")

        self.assertEqual(url, "https://storage/teaser.mp4")
        kwargs = self.studio.client.interactions.create.call_args.kwargs
        self.assertEqual(kwargs["model"], "gemini-omni-1.2-flash")
        self.assertEqual(kwargs["response_format"]["type"], "video")
        upload.assert_called_once()

    def test_generate_teaser_returns_none_when_no_video(self):
        mock_interaction = MagicMock()
        mock_interaction.output_video = None
        self.studio.client.interactions.create.return_value = mock_interaction

        self.assertIsNone(self.studio.generate_teaser("test prompt"))

    def test_generate_teaser_returns_none_on_failure(self):
        self.studio.client.interactions.create.side_effect = Exception("API Error")

        self.assertIsNone(self.studio.generate_teaser("test prompt"))

    def test_generate_teaser_surfaces_depleted_credits(self):
        self.studio.client.interactions.create.side_effect = Exception("Error code: 402 - prepayment credits are depleted")

        with self.assertRaisesRegex(RuntimeError, "prepayment credits are depleted"):
            self.studio.generate_teaser("test prompt")

    def test_generate_poster_calls_gemini_flash_image_with_correct_config(self):
        mock_response = MagicMock()
        mock_part = MagicMock()
        mock_part.inline_data.data = b"test-image-data"
        mock_response.candidates[0].content.parts = [mock_part]
        self.studio.client.models.generate_content.return_value = mock_response
        
        result = self.studio.generate_poster("Test Title", "Sci-Fi", "Cinematic")
        
        # Verify generate_content call
        args, kwargs = self.studio.client.models.generate_content.call_args
        self.assertEqual(kwargs['model'], 'gemini-3.1-flash-image')
        self.assertIn("Test Title", kwargs['contents'])
        config = kwargs['config']
        self.assertEqual(config.image_config.aspect_ratio, '3:4')
        self.assertIsNotNone(result)

    def test_generate_character_anchor_calls_gemini_flash_image_with_correct_config(self):
        mock_response = MagicMock()
        mock_part = MagicMock()
        mock_part.inline_data.data = b"test-image-data"
        mock_response.candidates[0].content.parts = [mock_part]
        self.studio.client.models.generate_content.return_value = mock_response
        
        result = self.studio.generate_character_anchor("A mysterious hero")
        
        # Verify generate_content call
        args, kwargs = self.studio.client.models.generate_content.call_args
        self.assertEqual(kwargs['model'], 'gemini-3.1-flash-image')
        self.assertIn("A mysterious hero", kwargs['contents'])
        config = kwargs['config']
        self.assertEqual(config.image_config.aspect_ratio, '1:1')
        self.assertGreater(len(result), 0)

    def test_get_operation_status_retrieves_video_uri(self):
        operation_id = "test-op-123"
        mock_operation = MagicMock()
        mock_operation.done = True
        mock_operation.error = None
        
        # Mock response object
        mock_response = MagicMock()
        mock_video = MagicMock()
        mock_video.video.uri = "https://example.com/video.mp4"
        mock_response.generated_videos = [mock_video]
        mock_operation.response = mock_response
        
        self.studio.client.operations.get.return_value = mock_operation
        
        status = self.studio.get_operation_status(operation_id)
        
        # Verify the call used a GenerateVideosOperation with the correct name
        args, kwargs = self.studio.client.operations.get.call_args
        passed_op = args[0]
        from google.genai import types
        self.assertIsInstance(passed_op, types.GenerateVideosOperation)
        self.assertEqual(passed_op.name, operation_id)
        self.assertTrue(status['done'])
        self.assertEqual(status['video_uri'], "https://example.com/video.mp4")

if __name__ == "__main__":
    unittest.main()
