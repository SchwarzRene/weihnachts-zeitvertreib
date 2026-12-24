"""Bundle index.html + data/*.js + mermaid.min.js into one shareable file: overview.html"""
from pathlib import Path
root = Path(__file__).parent
files = sorted((root / "data").glob("*.js"))
data = "\n".join("<script>\n" + f.read_text(encoding="utf-8") + "\n</script>" for f in files)
mermaid = (root / "mermaid.min.js").read_text(encoding="utf-8").replace("</script", "<\\/script")
html = (root / "index.html").read_text(encoding="utf-8").replace("<!--DATA-->", data)
html = html.replace('<script src="mermaid.min.js"></script>', "<script>" + mermaid + "</script>")
(root / "overview.html").write_text(html, encoding="utf-8")
