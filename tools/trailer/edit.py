#!/usr/bin/env python3
"""
Cuts the trailer: shots recorded from the game (trailer/frames, see capture.mjs),
text cards, flashes, letterbox, grade, the game's own music (music.mjs) and
synthesized booms. Writes trailer/dagnys-aventyr-trailer.mp4.

Usage: python3 tools/trailer/edit.py   (needs ffmpeg, and the dev server on 5197 for the music)
"""
import json
import os
import subprocess

FPS = 30
W, H = 1280, 720
BAR = 92  # 2.39:1 letterbox
ROOT = 'trailer'
BUILD = f'{ROOT}/build'
FRAMES = f'{ROOT}/frames'
SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'
SERIF_I = '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf'
TITLE = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
os.makedirs(BUILD, exist_ok=True)


def run(args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def esc(t):
    return t.replace('\\', '\\\\').replace(':', '\\:').replace("'", "’").replace('%', '\\%')


def text(t, font, size, y, color='#efe6d0', fade=(0.5, 0.5), dur=None, start=0.0):
    """A drawtext that fades in and out (alpha over time)."""
    a_in, a_out = fade
    end = dur if dur is not None else 999
    alpha = (f"if(lt(t,{start}),0,if(lt(t,{start + a_in}),(t-{start})/{a_in},"
             f"if(lt(t,{end - a_out}),1,if(lt(t,{end}),({end}-t)/{a_out},0))))")
    return (f"drawtext=fontfile={font}:text='{esc(t)}':fontsize={size}:fontcolor={color}:"
            f"x=(w-text_w)/2:y={y}:alpha='{alpha}'")


segments = []  # (path, seconds)


def card(name, lines, dur, font=SERIF_I, size=46):
    """Black, with lines of text fading in and out."""
    out = f'{BUILD}/{name}.mp4'
    n = len(lines)
    filters = []
    for i, ln in enumerate(lines):
        y = f'(h-{n * size * 1.5:.0f})/2+{i * size * 1.5:.0f}'
        filters.append(text(ln, font, size, y, dur=dur, start=0.15 * i))
    run(['ffmpeg', '-y', '-f', 'lavfi', '-i', f'color=c=black:s={W}x{H}:r={FPS}:d={dur}',
         '-vf', ','.join(filters) if filters else 'null', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', out])
    segments.append((out, dur))


def black(name, dur):
    card(name, [], dur)


def flash(name, frames=3):
    out = f'{BUILD}/{name}.mp4'
    dur = frames / FPS
    run(['ffmpeg', '-y', '-f', 'lavfi', '-i', f'color=c=#fff4e0:s={W}x{H}:r={FPS}:d={dur}',
         '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', out])
    segments.append((out, dur))


def shot(name, src, start=0.0, dur=None, zoom=0.0007, subtitle=None, dark=0.0, shake=False):
    """A shot from the game: upscaled crisp, slowly pushed in, graded, letterboxed."""
    out = f'{BUILD}/{name}.mp4'
    frames = sorted(os.listdir(f'{FRAMES}/{src}'))
    first = int(start * FPS)
    count = len(frames) - first if dur is None else int(dur * FPS)
    dur = count / FPS
    vf = [f'scale={W * 2}:{H * 2}:flags=neighbor',
          f"zoompan=z='1+{zoom}*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'+{'(random(1)-0.5)*6' if shake else '0'}:d=1:s={W}x{H}:fps={FPS}",
          f'eq=brightness={-0.03 - dark}:contrast=1.08:saturation=0.82',
          'vignette=PI/4.5',
          f'drawbox=x=0:y=0:w={W}:h={BAR}:color=black:t=fill',
          f'drawbox=x=0:y={H - BAR}:w={W}:h={BAR}:color=black:t=fill']
    if subtitle:
        vf.append(text(subtitle, SERIF_I, 30, H - BAR + 28, dur=dur, fade=(0.4, 0.4)))
    run(['ffmpeg', '-y', '-framerate', str(FPS), '-start_number', str(first), '-i', f'{FRAMES}/{src}/%04d.png',
         '-frames:v', str(count), '-vf', ','.join(vf), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', out])
    segments.append((out, dur))


def title(name, dur):
    out = f'{BUILD}/{name}.mp4'
    vf = [text('DAGNYS ÄVENTYR', TITLE, 92, '(h/2)-110', color='#f0d27a', dur=dur, fade=(0.08, 0.8)),
          text('Ett äventyr i svensk folktro', SERIF_I, 38, '(h/2)+20', dur=dur, fade=(1.2, 0.8), start=0.9),
          text('Kommer snart', SERIF, 30, '(h/2)+120', color='#bfb3a0', dur=dur, fade=(1.0, 0.8), start=1.8)]
    run(['ffmpeg', '-y', '-f', 'lavfi', '-i', f'color=c=black:s={W}x{H}:r={FPS}:d={dur}',
         '-vf', ','.join(vf), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '16', out])
    segments.append((out, dur))


def now():
    return sum(d for _, d in segments)


cues = [{'at': 0.0, 'song': 'vantan'}]
booms = []  # seconds where a boom hits

# --- Act 1: the summer, the lake, grandmother -----------------------------------------
card('c01', ['Sommaren 1964.'], 2.6, font=SERIF, size=44)
shot('s_by', 'by', dur=3.6, subtitle='Runt sjön har platserna somnat, en efter en.')
shot('s_sjon', 'sjon', start=0.5, dur=3.2, subtitle='Mormor säger att det bara är sagor.')
card('c02', ['Men mormor har regler.'], 2.6)

# --- Act 2: the rules, and the places they are about ----------------------------------
for i, (rule, src) in enumerate([
    ('Gå aldrig ensam till forsen.', 'forsen'),
    ('Svara aldrig när någon ropar ditt namn i skogen.', 'skogen'),
    ('Hälsa alltid på rået när du går in i gruvan.', 'gruvan'),
    ('Och dansa aldrig när ingen spelar.', 'dansbanan'),
]):
    card(f'r{i}', [rule], 2.4, size=42)
    booms.append(now())
    shot(f'p{i}', src, start=1.0, dur=2.4, zoom=0.0012, dark=0.04)

black('b01', 0.7)
card('c03', ['Dagny har aldrig varit bra på regler.'], 2.8)

# --- Act 3: the montage --------------------------------------------------------------
cues.append({'at': now(), 'song': 'boss'})
booms.append(now())
flash('f00')
for i, (src, start, dur) in enumerate([
    ('eld', 0.0, 1.2), ('klockaren', 0.2, 1.1), ('hamn', 0.0, 1.2), ('aska', 0.0, 1.2),
    ('lyse', 0.0, 1.1), ('ratten', 0.3, 1.2), ('vev', 0.0, 1.0), ('grim', 0.0, 1.2),
]):
    if src == 'aska':
        cues.append({'at': now() + 0.25, 'sfx': 'thunder'})
    shot(f'm{i}', src, start=start, dur=dur, zoom=0.002, shake=src in ('grim', 'aska'))
    if i in (2, 5):
        flash(f'f{i + 1}', 2)

# --- Act 4: the mountain --------------------------------------------------------------
cues.append({'at': now(), 'song': None})
black('b02', 0.9)
cues.append({'at': now(), 'song': 'vantan'})
card('c04', ['Och i berget…'], 2.2)
shot('s_berget', 'berget', start=0.5, dur=4.4, zoom=0.0009, dark=0.05, subtitle='…väntar någon som känner henne.')
black('b03', 0.6)

# --- Title ---------------------------------------------------------------------------
booms.append(now())
cues.append({'at': now() + 0.6, 'song': 'titel'})
title('t01', 6.5)

total = now()
# Picture.
with open(f'{BUILD}/list.txt', 'w') as f:
    for p, _ in segments:
        f.write(f"file '{os.path.abspath(p)}'\n")
run(['ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', f'{BUILD}/list.txt', '-c', 'copy', f'{BUILD}/picture.mp4'])

# Music, from the game.
with open(f'{BUILD}/cues.json', 'w') as f:
    json.dump(cues, f)
subprocess.run(['node', 'tools/trailer/music.mjs', f'{BUILD}/cues.json', str(total + 1), f'{BUILD}/music.wav'], check=True)

# A boom: a low falling tone and a burst of noise, decaying.
run(['ffmpeg', '-y', '-f', 'lavfi', '-i',
     "aevalsrc='0.9*sin(2*PI*(55-25*t)*t)*exp(-2.2*t)+0.35*(random(0)*2-1)*exp(-9*t)':s=44100:d=2.5",
     '-af', 'lowpass=f=900', f'{BUILD}/boom.wav'])
inputs = ['-i', f'{BUILD}/music.wav']
for _ in booms:
    inputs += ['-i', f'{BUILD}/boom.wav']
mix = ''.join(f'[{i + 1}:a]adelay={int(t * 1000)}|{int(t * 1000)}[b{i}];' for i, t in enumerate(booms))
mix += '[0:a]volume=3.2[m];[m]' + ''.join(f'[b{i}]' for i in range(len(booms))) + f'amix=inputs={len(booms) + 1}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=14,afade=t=out:st={total - 1.2}:d=1.2[a]'
run(['ffmpeg', '-y', *inputs, '-filter_complex', mix, '-map', '[a]', '-t', str(total), f'{BUILD}/sound.wav'])

out = f'{ROOT}/dagnys-aventyr-trailer.mp4'
run(['ffmpeg', '-y', '-i', f'{BUILD}/picture.mp4', '-i', f'{BUILD}/sound.wav', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
     '-shortest', '-movflags', '+faststart', out])
print(f'{out}: {total:.1f} s')
