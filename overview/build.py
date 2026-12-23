"""Bundle index.html + data/*.js into one shareable file: overview.html"""
from pathlib import Path
root = Path(__file__).parent
files = sorted((root / "data").glob("*.js"))
data = "\n".join("<script>\n" + f.read_text(encoding="utf-8") + "\n</script>" for f in files)
html = (root / "index.html").read_text(encoding="utf-8").replace("<!--DATA-->", data)
(root / "overview.html").write_text(html, encoding="utf-8")
