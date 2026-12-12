"""Prepare a local compatibility kernel from the exact trusted legacy reference."""
import hashlib
import re
from generate_opponent_analysis import ALLOWED, replace_once


def generate_kernel(raw):
    if hashlib.sha256(raw).hexdigest() not in ALLOWED:
        raise ValueError('Unrecognized reference SHA-256')
    matches = re.findall(r'<script type="text/plain" id="teamLabBootSource">(.*?)</script>', raw.decode('utf-8'), re.S)
    if len(matches) != 1:
        raise ValueError('Expected exactly one boot source')
    source = matches[0]
    source = replace_once(source, 'const E=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));', 'const E=Object.freeze({});')
    for marker in ("document.addEventListener('pointerdown',e=>{if(!e.target.closest('.pokemon-name-wrap'))", "document.addEventListener('pointerdown',e=>{if(!e.target.closest('.intel-input-wrap'))", "document.addEventListener('error',event=>"):
        if source.count(marker) != 1:
            raise ValueError('Unexpected UI registration')
        start = source.index(marker)
        end = source.index('\n', start)
        source = source[:start] + source[end:]
    start_marker = 'const quickDamageLaunch=document.getElementById('
    end_marker = '// M-C field mechanics shared by damage, live advice and speed.'
    if source.count(start_marker) != 1 or source.count(end_marker) != 1:
        raise ValueError('Unexpected UI binding boundary')
    start, end = source.index(start_marker), source.index(end_marker)
    if end <= start:
        raise ValueError('Invalid binding boundary')
    source = source[:start] + source[end:]
    source = replace_once(source, 'ensureObservationDatalists();renderAll();\n', '\n')
    # No persistence and no rendering. Keep publication of the result rows.
    source = replace_once(source, 'rSave();renderResults(results);_lastAnalyzeMs=', '_lastAnalyzeMs=')
    # Surface unexpected migration exceptions instead of silently swallowing them.
    marker = '\n  }catch(e){}\n}\nfunction normalizeRankName'
    source = replace_once(source, marker, '\n  }catch(e){throw e}\n}\nfunction normalizeRankName')
    return source
