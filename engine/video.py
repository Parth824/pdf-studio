"""Bounded public video downloads. JSON-lines progress on stdout."""
import ipaddress
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import time
from urllib.parse import urlsplit, urljoin

ROOT=Path(__file__).resolve().parent.parent
LIMIT=250*1024*1024
PLATFORMS={
    'YouTube':('youtube.com','youtu.be'), 'Instagram':('instagram.com',),
    'Facebook':('facebook.com','fb.watch','fb.com'), 'TikTok':('tiktok.com',),
    'Pinterest':('pinterest.com','pin.it'), 'Reddit':('reddit.com','redd.it'),
    'Threads':('threads.net','threads.com'), 'Dailymotion':('dailymotion.com','dai.ly'),
}

def validate_url(value):
    if not isinstance(value,str) or len(value)>4096 or re.search(r'[\x00-\x20\\]',value):
        raise ValueError('Paste a valid public video link.')
    try:parsed=urlsplit(value);port=parsed.port
    except ValueError:raise ValueError('Paste a valid public video link.') from None
    if parsed.scheme!='https' or parsed.username or parsed.password or port not in (None,443):
        raise ValueError('Use an HTTPS video link without login details or a custom port.')
    host=(parsed.hostname or '').lower()
    for platform,domains in PLATFORMS.items():
        if any(host==domain or host.endswith('.'+domain) for domain in domains):return platform
    raise ValueError('Use a link from YouTube, Instagram, Facebook, TikTok, Pinterest, Reddit, Threads or Dailymotion.')

def public_address(address):
    try:
        ip=ipaddress.ip_address(address.split('%')[0])
        if '%' in address:return False
        if isinstance(ip,ipaddress.IPv6Address) and ip.ipv4_mapped:ip=ip.ipv4_mapped
        return ip.is_global and not ip.is_multicast and not ip.is_reserved
    except ValueError:return False

def install_network_guard():
    """Check every DNS result and pin connect() to the validated address.

    Applies to redirects, manifests and media CDN requests, not just input URLs.
    Run only inside the isolated downloader process; never in the app server.
    """
    lookup=socket.getaddrinfo
    connect=socket.socket.connect
    connect_ex=socket.socket.connect_ex
    def safe_lookup(host,port,*args,**kwargs):
        if str(port) not in ('80','443'):raise OSError('Only public HTTP and HTTPS destinations are allowed.')
        answers=lookup(host,port,*args,**kwargs)
        if not answers or any(not public_address(item[4][0]) for item in answers):
            raise OSError('Private and internal network destinations are blocked.')
        return answers
    def pinned(sock,address):
        if not isinstance(address,tuple) or sock.family not in (socket.AF_INET,socket.AF_INET6):
            raise OSError('Unsupported network destination.')
        answers=safe_lookup(address[0],address[1],sock.family,socket.SOCK_STREAM)
        return answers[0][4]
    socket.getaddrinfo=safe_lookup
    socket.socket.connect=lambda sock,address:connect(sock,pinned(sock,address))
    socket.socket.connect_ex=lambda sock,address:connect_ex(sock,pinned(sock,address))

def curl_destination(url):
    parsed=urlsplit(url)
    if parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password:
        raise OSError('Only public HTTP and HTTPS destinations are allowed.')
    port=parsed.port or (443 if parsed.scheme=='https' else 80)
    if port not in (80,443):raise OSError('Only public HTTP and HTTPS destinations are allowed.')
    answers=socket.getaddrinfo(parsed.hostname,port,type=socket.SOCK_STREAM)
    if not answers or any(not public_address(item[4][0]) for item in answers):
        raise OSError('Private and internal network destinations are blocked.')
    addresses=sorted({item[4][0] for item in answers},key=lambda value:':' in value)
    address=addresses[0]
    return f'{parsed.hostname}:{port}:'+('['+address+']' if ':' in address else address)

def guard_curl_handler(handler):
    """Native curl bypasses Python sockets: pin DNS and handle redirects ourselves."""
    from curl_cffi import CurlOpt
    from yt_dlp.networking.exceptions import HTTPError
    create=handler._create_instance
    def create_guarded(*args,**kwargs):
        session=create(*args,**kwargs)
        request=session.request
        def send_guarded(*args,**kwargs):
            destination=curl_destination(kwargs['url'])
            session.curl_options.update({CurlOpt.RESOLVE:[destination.encode()],CurlOpt.PROXY:b'',
                CurlOpt.NOPROXY:b'*',CurlOpt.FRESH_CONNECT:1,CurlOpt.FORBID_REUSE:1})
            kwargs['allow_redirects']=False
            kwargs['max_redirects']=0
            return request(*args,**kwargs)
        session.request=send_guarded
        return session
    handler._create_instance=create_guarded
    send=handler._send
    def redirects(request):
        current=request.copy();current.proxies={'all':None,'no':'*'}
        for _ in range(6):
            try:return send(current)
            except HTTPError as error:
                response=error.response
                if response.status not in (301,302,303,307,308):raise
                location=response.headers.get('Location')
                if not location:raise
                target=urljoin(current.url,location)
                # Validate before another handler/session can contact the redirect.
                curl_destination(target)
                if urlsplit(target).hostname!=urlsplit(current.url).hostname:
                    for key in ('Authorization','Cookie','Host'):current.headers.pop(key,None)
                if response.status==303 or (response.status in (301,302) and current.method=='POST'):
                    current.method='GET';current.data=None
                response.close();current.url=target
        raise OSError('Too many video redirects.')
    handler._send=redirects

def emit(event,**values):print(json.dumps({'event':event,**values},ensure_ascii=True),flush=True)

def friendly_error(error):
    message=str(error).lower()
    if 'private' in message and ('network' in message or 'destination' in message):return 'The link redirected to a blocked internal network address.'
    if any(word in message for word in ('sign in','login','log in','cookies','private video','authentication','age-restricted')):
        return 'This platform requires a login or access permission for this video. Try another public video; account cookies are not used.'
    if any(word in message for word in ('403','429','bot','challenge','blocked','rate limit','captcha')):
        return 'The platform blocked this request or temporarily limited downloads from this connection. Try later or use another public link.'
    if any(word in message for word in ('copyright','drm','protected')):return 'This video is protected or unavailable for downloading.'
    if any(word in message for word in ('too large','size limit','250 mb')):return 'This download exceeds the 250 MB limit. Choose a lower quality or a shorter video.'
    if any(word in message for word in ('30 minutes','live stream','single video','public video','threads','quality','ffmpeg')):return str(error)[:350]
    if any(word in message for word in ('not available','unavailable','removed','not found','404','no video')):return 'The video is unavailable, removed, region-restricted, or not exposed as a public video.'
    if any(word in message for word in ('timed out','resolve','connection','network')):return 'The video platform could not be reached. Check the host computer’s connection and try again.'
    return 'This video could not be downloaded. Try another public video or a different quality; support varies by platform and source.'

def threads_info(ydl,url):
    """Read only video metadata exposed by the public page, without login APIs."""
    from bs4 import BeautifulSoup
    with ydl.urlopen(url) as response:
        body=response.read(5*1024*1024+1)
    if len(body)>5*1024*1024:raise ValueError('Threads returned an oversized public page.')
    soup=BeautifulSoup(body,'html.parser')
    def meta(key):
        tag=soup.find('meta',attrs={'property':key})
        return tag.get('content','') if tag else ''
    media=meta('og:video:secure_url') or meta('og:video') or meta('og:video:url')
    post_code=urlsplit(url).path.rstrip('/').split('/')[-1]
    if not media:
        for script in soup.find_all('script',type='application/ld+json'):
            try:data=json.loads(script.string or script.get_text())
            except (ValueError,TypeError):continue
            pending=[data]
            while pending:
                item=pending.pop()
                if isinstance(item,list):pending.extend(item)
                elif isinstance(item,dict):
                    if item.get('@type')=='VideoObject' and isinstance(item.get('contentUrl'),str):media=item['contentUrl'];break
                    pending.extend(value for value in item.values() if isinstance(value,(dict,list)))
            if media:break
    if not media:
        for script in soup.find_all('script',type='application/json'):
            try:data=json.loads(script.string or script.get_text())
            except (ValueError,TypeError):continue
            pending=[data]
            while pending:
                item=pending.pop()
                if isinstance(item,list):pending.extend(item)
                elif isinstance(item,dict):
                    # Ignore recommendations: only use the exact post in the URL.
                    if (item.get('code') or item.get('shortcode'))==post_code:
                        for version in item.get('video_versions') or []:
                            if isinstance(version,dict) and isinstance(version.get('url'),str):
                                media=version['url'];break
                    pending.extend(value for value in item.values() if isinstance(value,(dict,list)))
                    if media:break
            if media:break
    if not media or urlsplit(media).scheme!='https':
        raise ValueError('Threads did not provide a downloadable video for this post. Private and login-only videos are not supported.')
    return {'id':urlsplit(url).path.rstrip('/').split('/')[-1], 'title':meta('og:title') or 'Threads video',
            'webpage_url':url,'thumbnail':meta('og:image'),'extractor_key':'ThreadsPublic',
            'formats':[{'format_id':'public','url':media,'ext':'mp4','protocol':'https','vcodec':'h264','acodec':'aac'}]}

def allowed_formats(info):
    formats=info.get('formats') or ([info] if info.get('url') else [])
    return [item for item in formats if not item.get('has_drm') and
            item.get('protocol') in ('http','https','m3u8_native','m3u8','http_dash_segments') and
            urlsplit(item.get('url','')).scheme in ('http','https')]

def check_info(info):
    if not info or info.get('_type') in ('playlist','multi_video') or 'entries' in info:
        raise ValueError('Paste a single video link, not a playlist, profile, or carousel.')
    if info.get('is_live') or info.get('live_status') in ('is_live','is_upcoming','post_live'):
        raise ValueError('Live streams are not supported. Use a finished public video.')
    if (info.get('duration') or 0)>1800:raise ValueError('Use videos of 30 minutes or less.')
    info['formats']=allowed_formats(info)
    if not info['formats']:raise ValueError('No public video formats are available; DRM-protected videos are not supported.')

class QuietLogger:
    def debug(self,*args):pass
    def info(self,*args):pass
    def warning(self,*args):
        if os.environ.get('VIDEO_ENGINE_DEBUG')=='1':print(*args,file=sys.stderr,flush=True)
    def error(self,*args):pass

def run(job):
    import yt_dlp
    # Remote fetching must stay inside the guarded HTTP implementations.
    # FFmpeg is permitted only for local files after the download completes.
    from yt_dlp.downloader.external import ExternalFD
    def reject_external_download(*args,**kwargs):
        raise ValueError('This video requires an unsupported external download protocol.')
    ExternalFD.real_download=reject_external_download
    from yt_dlp.postprocessor.ffmpeg import FFmpegPostProcessor
    metadata=FFmpegPostProcessor.get_metadata_object
    def local_metadata(self,path,opts=None):
        return metadata(self,path,['-protocol_whitelist','file,pipe']+list(opts or []))
    FFmpegPostProcessor.get_metadata_object=local_metadata
    def local_audio_codec(self,path):
        details=self.get_metadata_object(path)
        return next((stream.get('codec_name') for stream in details.get('streams',[]) if stream.get('codec_type')=='audio'),None)
    FFmpegPostProcessor.get_audio_codec=local_audio_codec
    platform=validate_url(job.get('url'))
    directory=Path(job['directory']).resolve()
    directory.mkdir(parents=True,exist_ok=True)
    ffmpeg=os.environ.get('FFMPEG_PATH') or shutil.which('ffmpeg') or (r'C:\ffmpeg\bin\ffmpeg.exe' if Path(r'C:\ffmpeg\bin\ffmpeg.exe').is_file() else None)
    local_deno=ROOT/'.runtime'/'tools'/'deno.exe'
    deno=os.environ.get('DENO_PATH') or shutil.which('deno') or (str(local_deno) if local_deno.is_file() else '')
    runtimes={'deno':{'path':deno}} if Path(deno).is_file() else {}
    if not runtimes and shutil.which('node'):runtimes={'node':{'path':shutil.which('node')}}
    options={'quiet':True,'no_warnings':True,'logger':QuietLogger(),'noplaylist':True,
             'playlistend':1,'extract_flat':False,'skip_download':True,'cachedir':False,
             'socket_timeout':20,'retries':1,'extractor_retries':1,'fragment_retries':1,
             'proxy':'','nocheckcertificate':False,'enable_file_urls':False,
             'js_runtimes':runtimes,'remote_components':set(),'ffmpeg_location':ffmpeg,
             'hls_prefer_native':True,'concurrent_fragment_downloads':1,
             'skip_unavailable_fragments':False,
             'outtmpl':str(directory/'media.%(ext)s'),'max_filesize':LIMIT,
             'windowsfilenames':True,'overwrites':True,'continuedl':False}
    options['postprocessor_args']={'ffmpeg_i':['-protocol_whitelist','file,pipe']}
    if platform=='Dailymotion':
        from yt_dlp.networking.impersonate import ImpersonateTarget
        options['impersonate']=ImpersonateTarget(client='firefox')
    # Guard Python sockets and native curl separately.
    install_network_guard()
    with yt_dlp.YoutubeDL(options) as ydl:
        from yt_dlp.networking._urllib import UrllibRH
        try:
            from yt_dlp.networking._curlcffi import CurlCFFIRH
        except ImportError:CurlCFFIRH=type(None)
        director=ydl._request_director
        for key,handler in list(director.handlers.items()):
            if isinstance(handler,CurlCFFIRH):guard_curl_handler(handler)
            elif not isinstance(handler,UrllibRH):handler.close();del director.handlers[key]
        emit('progress',stage='Reading video information',percent=0)
        info=threads_info(ydl,job['url']) if platform=='Threads' else ydl.extract_info(job['url'],download=False)
        check_info(info)
        formats=info['formats']
        summary={'title':str(info.get('title') or 'Video')[:240],'platform':platform,
                 'creator':str(info.get('uploader') or info.get('channel') or '')[:120],
                 'duration':info.get('duration'),'qualities':sorted({int(f['height']) for f in formats if f.get('height')},reverse=True),
                 'audio':any(f.get('acodec')!='none' for f in formats),'ffmpeg':bool(ffmpeg)}
        if job['action']=='inspect':
            thumbnail=info.get('thumbnail')
            if thumbnail and urlsplit(thumbnail).scheme=='https':
                try:
                    import io
                    from PIL import Image
                    with ydl.urlopen(thumbnail) as response:data=response.read(5*1024*1024+1)
                    if len(data)<=5*1024*1024:
                        with Image.open(io.BytesIO(data)) as image:
                            image.thumbnail((640,360));image.convert('RGB').save(directory/'thumbnail.jpg','JPEG',quality=80)
                        summary['thumbnail']=True
                except Exception:pass
            emit('result',info=summary)
            return
        output=job.get('format','mp4');quality=str(job.get('quality','best'))
        if output not in ('mp4','mp3','original') or quality not in ('best','2160','1440','1080','720','480','360'):
            raise ValueError('Choose a valid format and quality.')
        if output in ('mp4','mp3') and not ffmpeg:raise ValueError('FFmpeg must be installed on the host to prepare MP4 or MP3 downloads.')
        cap='' if quality=='best' else f'[height<=?{quality}]'
        selection=(f'bv*{cap}+ba/b{cap}' if ffmpeg else f'b{cap}')
        processors=[]
        if output=='mp3':
            selection='bestaudio/best'
            processors=[{'key':'FFmpegExtractAudio','preferredcodec':'mp3','preferredquality':'192'}]
        elif output=='mp4':
            selection=f'bv*[ext=mp4]{cap}+ba[ext=m4a]/b[ext=mp4]{cap}/bv*{cap}+ba/b{cap}'
            processors=[{'key':'FFmpegVideoConvertor','preferedformat':'mp4'}]
        last=[0.0]
        def progress(event):
            total_size=0
            for path in directory.iterdir():
                try:
                    if path.is_file():total_size+=path.stat().st_size
                except FileNotFoundError:pass
            if total_size>LIMIT:raise ValueError('Download exceeds the 250 MB size limit.')
            if time.monotonic()-last[0]<.5 and event.get('status')!='finished':return
            last[0]=time.monotonic()
            total=event.get('total_bytes') or event.get('total_bytes_estimate') or 0
            emit('progress',stage='Preparing file' if event.get('status')=='finished' else 'Downloading video',
                 percent=min(95,round(event.get('downloaded_bytes',0)/total*95)) if total else None,
                 downloaded=event.get('downloaded_bytes',0),total=total or None)
        ydl.params.update({'skip_download':False,'format':selection,'merge_output_format':'mp4' if output=='mp4' else None,
                           'progress_hooks':[progress], 'postprocessor_hooks':[lambda _:emit('progress',stage='Preparing download',percent=97)]})
        ydl.add_progress_hook(progress)
        ydl.add_postprocessor_hook(lambda _:emit('progress',stage='Preparing download',percent=97))
        # YoutubeDL compiles this selector during construction; params alone do
        # not change the selection used by process_ie_result on inspected data.
        ydl.format_selector=ydl.build_format_selector(selection)
        # Build postprocessors after changing params; YoutubeDL loads them on construction.
        from yt_dlp.postprocessor import get_postprocessor
        for processor in processors:
            values=dict(processor);key=values.pop('key');ydl.add_post_processor(get_postprocessor(key)(ydl,**values))
        info.pop('requested_formats',None);info.pop('requested_downloads',None)
        ydl.process_ie_result(info,download=True)
        outputs=[p for p in directory.glob('media.*') if p.suffix.lower() in ('.mp4','.mp3','.webm','.mkv','.m4a','.ogg','.opus','.mov')]
        if output!='original':outputs=[p for p in outputs if p.suffix=='.'+output]
        if len(outputs)!=1:raise ValueError('No downloadable file was produced for this quality.')
        file=outputs[0]
        if not 0<file.stat().st_size<=LIMIT:raise ValueError('Download exceeds the 250 MB size limit.')
        ffprobe=shutil.which('ffprobe') or (str(Path(ffmpeg).with_name('ffprobe.exe' if os.name=='nt' else 'ffprobe')) if ffmpeg else None)
        if ffprobe and Path(ffprobe).is_file():
            probe=subprocess.run([ffprobe,'-v','error','-protocol_whitelist','file,pipe','-show_entries','stream=codec_type,width,height:format=duration','-of','json',str(file)],capture_output=True,text=True,timeout=20,creationflags=0x08000000 if os.name=='nt' else 0)
            if probe.returncode:raise ValueError('The platform returned an invalid video file.')
            media=json.loads(probe.stdout)
            if float(media.get('format',{}).get('duration') or 0)>1800:raise ValueError('Use videos of 30 minutes or less.')
            if quality!='best' and output!='mp3' and any((stream.get('height') or 0)>int(quality) for stream in media.get('streams',[])):
                raise ValueError('The source did not provide the requested quality. Try another quality.')
        title=re.sub(r'[^\w .()-]','',summary['title'],flags=re.UNICODE).strip(' .')[:100] or 'video'
        emit('result',info=summary,file=file.name,name=title+file.suffix,size=file.stat().st_size)

if __name__=='__main__':
    try:run(json.loads(sys.stdin.read(10000)))
    except Exception as error:
        if os.environ.get('VIDEO_ENGINE_DEBUG')=='1':
            import traceback
            traceback.print_exc()
        emit('error',message=friendly_error(error));sys.exit(1)
