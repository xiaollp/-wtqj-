"""用法: python tests/compile-wechat.py <wcc-exec 目录>。只做模板/样式编译。"""
from pathlib import Path
import subprocess,sys,tempfile
root=Path(__file__).resolve().parents[1]/'miniprogram'
base=Path(sys.argv[1])
with tempfile.TemporaryDirectory(prefix='a-wechat-compile-') as out:
 for tool,ext in [('wcc','wxml'),('wcsc','wxss')]:
  files=[f.relative_to(root).as_posix() for f in root.rglob('*.'+ext)]
  subprocess.run([str(base/(tool+'.exe')),*files,'-o',str(Path(out)/(tool+'.js'))],cwd=root,check=True)
  print(tool, len(files), 'files compiled')
