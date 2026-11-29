import io
import socket
import unittest
from unittest.mock import patch
from video import validate_url, public_address, install_network_guard, curl_destination, guard_curl_handler, check_info, threads_info, friendly_error

class VideoTests(unittest.TestCase):
    def test_platforms_and_short_links(self):
        urls={'YouTube':'https://youtu.be/jNQXAC9IVRw','Instagram':'https://www.instagram.com/reel/example/',
              'Facebook':'https://fb.watch/example/','TikTok':'https://vm.tiktok.com/example/',
              'Pinterest':'https://pin.it/example','Reddit':'https://www.reddit.com/r/videos/comments/example/',
              'Threads':'https://www.threads.com/@example/post/ABC','Dailymotion':'https://dai.ly/example'}
        for platform,url in urls.items():self.assertEqual(validate_url(url),platform)
    def test_rejects_unsafe_or_unrelated_urls(self):
        for url in ('file:///etc/passwd','http://youtube.com/watch?v=x','https://127.0.0.1/',
                    'https://youtube.com.evil.example/a','https://youtube.com@localhost/a',
                    'https://youtube.com:8443/a','https://youtube.com\\@localhost/a',
                    'https://user:password@youtube.com/a','https://youtube.com/\nheader','https://example.com/video.mp4'):
            with self.subTest(url=url),self.assertRaises(ValueError):validate_url(url)
    def test_address_ranges(self):
        for value in ('127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','0.0.0.0','100.64.0.1',
                      '::1','fe80::1','ff02::1','::ffff:127.0.0.1','::ffff:192.168.0.1','8.8.8.8%lo','224.0.0.1'):
            self.assertFalse(public_address(value),value)
        self.assertTrue(public_address('8.8.8.8'))
        self.assertTrue(public_address('2606:4700:4700::1111'))
    def test_dns_and_connect_guard(self):
        public=(socket.AF_INET,socket.SOCK_STREAM,6,'',('8.8.8.8',443))
        private=(socket.AF_INET,socket.SOCK_STREAM,6,'',('127.0.0.1',443))
        with patch('socket.getaddrinfo',return_value=[public]) as lookup,patch('socket.socket.connect') as connect,patch('socket.socket.connect_ex'):
            install_network_guard()
            with socket.socket() as client:
                client.connect(('media.example',443))
                self.assertEqual(connect.call_args.args[-1],('8.8.8.8',443))
                lookup.return_value=[private]
                with self.assertRaises(OSError):client.connect(('redirect.example',443))
                lookup.return_value=[public,private]
                with self.assertRaises(OSError):socket.getaddrinfo('mixed.example',443)
                lookup.return_value=[public]
                with self.assertRaises(OSError):client.connect(('media.example',22))
    def test_single_bounded_unprotected_video(self):
        base={'duration':19,'formats':[{'protocol':'https','url':'https://cdn.example/video.mp4','height':360}]}
        check_info(base)
        for extra in ({'_type':'playlist'},{'entries':[]},{'duration':1801},{'is_live':True},
                      {'formats':[{'protocol':'https','url':'https://cdn.example/a','has_drm':True}]},
                      {'formats':[{'protocol':'https','url':'file:///tmp/video'}]}):
            with self.subTest(extra=extra),self.assertRaises(ValueError):check_info({**base,**extra})
    def test_native_curl_pins_dns_and_disables_automatic_redirects(self):
        from curl_cffi import CurlOpt
        class Session:
            def __init__(self):self.curl_options={};self.options=None
            def request(self,**kwargs):self.options=kwargs;return 'result'
        class Handler:
            def _create_instance(self):return Session()
            def _send(self,request):return None
        with patch('socket.getaddrinfo',return_value=[(socket.AF_INET,socket.SOCK_STREAM,6,'',('8.8.8.8',443))]):
            handler=Handler();guard_curl_handler(handler);session=handler._create_instance()
            session.request(method='GET',url='https://cdn.example/video',allow_redirects=True)
            self.assertFalse(session.options['allow_redirects'])
            self.assertEqual(session.curl_options[CurlOpt.RESOLVE],[b'cdn.example:443:8.8.8.8'])
            self.assertEqual(session.curl_options[CurlOpt.PROXY],b'')
        with patch('socket.getaddrinfo',return_value=[(socket.AF_INET,socket.SOCK_STREAM,6,'',('169.254.169.254',443))]):
            with self.assertRaises(OSError):curl_destination('https://cdn.example/video')
    def test_native_curl_rejects_redirect_to_internal_address(self):
        from yt_dlp.networking import Request,Response
        from yt_dlp.networking.exceptions import HTTPError
        class Handler:
            def _create_instance(self):return None
            def _send(self,request):raise HTTPError(Response(io.BytesIO(b''),'https://public.example',headers={'Location':'https://127.0.0.1/private'},status=302))
        handler=Handler();guard_curl_handler(handler)
        with patch('socket.getaddrinfo',return_value=[(socket.AF_INET,socket.SOCK_STREAM,6,'',('127.0.0.1',443))]):
            with self.assertRaises(OSError):handler._send(Request('https://public.example'))
    def test_threads_only_public_structured_metadata(self):
        class Source:
            def __init__(self,body):self.body=body
            def urlopen(self,url):return io.BytesIO(self.body.encode())
        url='https://www.threads.com/@example/post/ABC'
        info=threads_info(Source('<meta property="og:video" content="https://cdn.example/movie.mp4"><meta property="og:title" content="Example">'),url)
        self.assertEqual(info['title'],'Example');self.assertEqual(info['formats'][0]['url'],'https://cdn.example/movie.mp4')
        info=threads_info(Source('<script type="application/ld+json">{"@graph":[{"@type":"VideoObject","contentUrl":"https://cdn.example/video.mp4"}]}</script>'),url)
        self.assertEqual(info['formats'][0]['url'],'https://cdn.example/video.mp4')
        info=threads_info(Source('<script type="application/json">{"post":{"code":"ABC","video_versions":[{"url":"https://cdn.example/abc.mp4"}]}}</script>'),url)
        self.assertEqual(info['formats'][0]['url'],'https://cdn.example/abc.mp4')
        with self.assertRaisesRegex(ValueError,'Threads did not provide'):threads_info(Source('<html>Log in to continue</html>'),url)
        with self.assertRaisesRegex(ValueError,'Threads did not provide'):threads_info(Source('<script type="application/json">{"code":"OTHER","video_versions":[{"url":"https://cdn.example/other.mp4"}]}</script>'),url)
    def test_actionable_errors_without_private_details(self):
        message=friendly_error('HTTP Error 403 for https://host.example/private?token=secret')
        self.assertIn('blocked',message);self.assertNotIn('secret',message)
        self.assertIn('login',friendly_error('Please sign in to view this video'))

if __name__=='__main__':unittest.main(verbosity=2)
