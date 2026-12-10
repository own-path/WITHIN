"""Bake verified landmark narration with OpenBMB VoxCPM1.5 on Apple Silicon."""
import argparse
import json
import pathlib
import subprocess
import tempfile

import mlx.core as mx
from mlx_audio.tts.generate import generate_audio
from mlx_audio.tts.utils import load_model

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('model')
    args=parser.parse_args()
    output=pathlib.Path(__file__).resolve().parent.parent/'dist/assets/voice'
    landmarks=json.loads((output/'landmarks.json').read_text())
    model=load_model(args.model)
    with tempfile.TemporaryDirectory(prefix='within-spoken-') as scratch:
        for landmark, entry in landmarks.items():
            for i,text in enumerate(entry['facts']):
                name=f'{landmark}-{i}'
                result=output/(name+'.mp3')
                if result.exists():
                    continue
                path=pathlib.Path(scratch)/(name+'.wav')
                for seed in (83042,451,1123):
                    mx.random.seed(seed)
                    generate_audio(text=text,model=model,file_prefix=name,output_path=scratch,
                                   join_audio=True,max_tokens=48)
                    seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries',
                        'format=duration','-of','csv=p=0',str(path)]))
                    if 3 < seconds < 14:
                        break
                subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(path),'-af',
                    'loudnorm=I=-18:TP=-2:LRA=7','-ac','1','-ar','24000','-b:a','48k',str(result)],check=True)
                print(name,flush=True)

if __name__=='__main__':
    main()
