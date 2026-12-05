import json
import re
import sqlite3
from collections import defaultdict
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent
WORKBOOK = ROOT / "Cronograma de actividades.xlsx"
COMMENTS = ROOT / "comentarios.db"

def comments_db():
    db = sqlite3.connect(COMMENTS, timeout=10)
    db.execute("CREATE TABLE IF NOT EXISTS comentarios (agencia TEXT NOT NULL, atm TEXT NOT NULL, comentario TEXT NOT NULL, PRIMARY KEY (agencia, atm))")
    return db

def read_data():
    book = load_workbook(WORKBOOK, data_only=True, read_only=True)
    sheet = book["Cronograma2"]
    models = {}
    if "mod" in book.sheetnames:
        for atm, model, *_ in book["mod"].iter_rows(min_row=2, values_only=True):
            if atm is not None and model is not None:
                models[str(atm).strip()] = str(model).strip()
    architecture_requirements = {}
    if "adecuacion_arq" in book.sheetnames:
        for atm, required, *_ in book["adecuacion_arq"].iter_rows(min_row=2, values_only=True):
            if atm is not None and required is not None:
                architecture_requirements[str(atm).strip()] = str(required).strip().upper()
    groups = defaultdict(list)
    def date_value(value):
        if isinstance(value, (date, datetime)):
            return value.date().isoformat() if isinstance(value, datetime) else value.isoformat()
        if isinstance(value, str) and value.strip().casefold() == "pendiente":
            return "PENDIENTE"
        return ""
    for row_number, row in enumerate(sheet.iter_rows(min_row=2, values_only=True), 2):
        agency, atm, activity, owner, progress, planned_start, planned_end, actual_start, actual_end = row[:9]
        if not any(value is not None for value in row):
            continue
        if not activity and not any(value is not None for value in row[3:]):
            continue
        if agency is None or atm is None or not activity:
            raise ValueError(f"Fila {row_number}: faltan agencia, ATM o actividad")
        if isinstance(progress, (int, float)):
            progress *= 100
        elif isinstance(progress, str):
            match = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*\\?%\s*", progress)
            if not match:
                raise ValueError(f"Fila {row_number}: progreso inválido")
            progress = float(match.group(1).replace(",", "."))
        elif progress is not None:
            raise ValueError(f"Fila {row_number}: progreso inválido")
        if progress is not None and not 0 <= progress <= 100:
            raise ValueError(f"Fila {row_number}: progreso fuera de rango")
        groups[(str(agency).strip(), str(atm).strip())].append({
            "actividad": str(activity), "responsable": str(owner or ""), "progreso": progress,
            "inicio": date_value(planned_start), "fin": date_value(planned_end),
            "inicio_real": date_value(actual_start), "fin_real": date_value(actual_end),
            "fila": row_number,
        })
    book.close()
    with comments_db() as db:
        comments = {(agency, atm): comment for agency, atm, comment in db.execute("SELECT agencia, atm, comentario FROM comentarios")}
    cases, tasks = [], []
    for index, ((agency, atm), entries) in enumerate(groups.items(), 1):
        def boundary(key, func):
            values = [entry[key] for entry in entries if entry[key]]
            if "PENDIENTE" in values:
                return "PENDIENTE"
            return func(values) if values else ""
        def matching(prefix):
            return [entry for entry in entries if entry["actividad"].casefold().startswith(prefix)]

        def project_start():
            starts = [entry["inicio_real"] for entry in matching("ingreso de carta de acondicionamiento")]
            if not starts or "PENDIENTE" in starts or any(not value for value in starts):
                return ""
            return min(starts)

        def milestone(prefixes, date_field="inicio_real", alternatives=False):
            found = [entry for prefix in prefixes for entry in matching(prefix)]
            if not found or (not alternatives and len(found) != len(prefixes)):
                return {"estado": "sin_dato", "fecha": ""}
            dates = [entry[date_field] for entry in found if (entry["progreso"] is None or entry["progreso"] < 100) and entry[date_field]]
            return {"estado": "realizado" if all(entry["progreso"] == 100 for entry in found) else "pendiente", "fecha": "PENDIENTE" if "PENDIENTE" in dates else min(dates) if dates else ""}

        def completed_date(prefix):
            found = matching(prefix)
            dates = [entry["fin_real"] for entry in found if entry["progreso"] == 100 and entry["fin_real"]]
            if "PENDIENTE" in dates:
                return "PENDIENTE"
            return max(dates) if dates else ""
        complete = all(entry["progreso"] == 100 for entry in entries)
        abastecimiento = matching("abastecimiento")
        architecture = matching("adecuación de arquitectura")
        security = [entry for entry in entries if entry["responsable"].strip().casefold() == "seguridad"]
        security_dates = [entry["fin_real"] for entry in security if entry["fin_real"]]
        security_end = (
            "PENDIENTE" if any(not entry["fin_real"] or entry["fin_real"] == "PENDIENTE" for entry in security)
            else max(security_dates) if security_dates else ""
        )
        area = {
            "estado": "no_aplica" if architecture_requirements.get(atm) in ("NO", "NO APLICA") else "pendiente",
            "fecha": architecture[0]["fin_real"] if architecture else "",
        }
        cases.append({
            "id": index, "agencia": agency, "atm": atm,
            "nombre": f"{agency} · ATM {atm}", "atms": 1,
            "modelo": models.get(atm, ""),
            "progreso": round(sum(entry["progreso"] for entry in entries) / len(entries), 1) if all(entry["progreso"] is not None for entry in entries) else None,
            "inicio_plan": boundary("inicio", min), "fin_plan": boundary("fin", max),
            "ejecucion_inicio": entries[0]["inicio"],
            "ejecucion_fin": abastecimiento[-1]["fin"] if abastecimiento else "",
            "inicio_real": project_start(),
            "fin_real": boundary("fin_real", max),
            "desabastecimiento": completed_date("desabastecimiento"),
            "abastecimiento": completed_date("abastecimiento"),
            "comentario": comments.get((agency, atm), ""),
            "hitos": {
                "retiro": milestone(["desmontaje", "desanclaje", "desanclase"], alternatives=True),
                "instalacion": milestone(["instalación de nuevos"]),
                "area": area,
                "alarmas": {
                    "estado": "realizado" if security and all(entry["progreso"] == 100 for entry in security) else "pendiente",
                    "fecha": security_end,
                },
                "software": milestone(["intervención de diebold"], "fin_real"),
                "abastecimiento": milestone(["abastecimiento"], "fin_real"),
            },
        })
        tasks.extend(dict(entry, caso_id=index, id=entry["fila"]) for entry in entries)
    return {"casos": cases, "tareas": tasks}

class Handler(BaseHTTPRequestHandler):
    def reply(self, status, content, kind):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.end_headers()
        self.wfile.write(content)
    def do_GET(self):
        if self.path == "/api/datos":
            try:
                data = read_data()
                return self.reply(200, json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8")
            except (OSError, ValueError, KeyError) as error:
                return self.reply(500, json.dumps({"error": str(error)}, ensure_ascii=False).encode(), "application/json; charset=utf-8")
        files = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"), "/estilos.css": ("estilos.css", "text/css")}
        if self.path not in files:
            return self.reply(404, b"No encontrado", "text/plain")
        name, kind = files[self.path]
        self.reply(200, (ROOT / name).read_bytes(), kind + "; charset=utf-8")

    def do_POST(self):
        if self.path != "/api/comentarios":
            return self.reply(404, b"No encontrado", "text/plain")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 20000:
                raise ValueError("Comentario demasiado largo")
            data = json.loads(self.rfile.read(size))
            agency, atm, comment = data["agencia"], data["atm"], data["comentario"]
            if not all(isinstance(value, str) for value in (agency, atm, comment)):
                raise ValueError("Datos inválidos")
            if (agency, atm) not in {(case["agencia"], case["atm"]) for case in read_data()["casos"]}:
                raise ValueError("Caso no encontrado en el Excel")
            with comments_db() as db:
                db.execute("INSERT INTO comentarios (agencia, atm, comentario) VALUES (?, ?, ?) ON CONFLICT(agencia, atm) DO UPDATE SET comentario=excluded.comentario", (agency, atm, comment))
            self.reply(200, b'{"ok":true}', "application/json")
        except (ValueError, KeyError, TypeError, OSError) as error:
            self.reply(400, json.dumps({"error": str(error)}, ensure_ascii=False).encode(), "application/json; charset=utf-8")

if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 8765), Handler)
    print("Seguimiento disponible en http://127.0.0.1:8765", flush=True)
    server.serve_forever()

