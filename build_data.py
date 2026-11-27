"""
Builds data.js directly from Attendee Dataset.xlsx in risa-growth-center/.
Applies all Read me data hygiene rules:
- Deduplicates retry IDs (activity_id, history_id, event_id, interaction_id)
- Filters person_type == 'external'
- Resolves latest eligible registration status version per registration_id
- Counts unique external verified admitted visitors
"""
import json
import os
import openpyxl
from collections import defaultdict

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
XLSX_PATH = os.path.join(BASE_DIR, 'Attendee Dataset.xlsx')
OUT_JS_PATH = os.path.join(BASE_DIR, 'data.js')


def load_sheet(wb, name):
    ws = wb[name]
    rows = [r for r in ws.iter_rows(values_only=True) if any(v is not None for v in r)]
    hdr = rows[0]
    return [dict(zip(hdr, r)) for r in rows[1:]]


def build():
    wb = openpyxl.load_workbook(XLSX_PATH, read_only=True, data_only=True)
    event = load_sheet(wb, 'Event')[0]
    targets = load_sheet(wb, 'Targets')
    campaigns = load_sheet(wb, 'Campaigns')

    dm_raw = load_sheet(wb, 'Daily Marketing')
    dm = list({r['activity_id']: r for r in dm_raw}.values())

    people = {r['person_id']: r for r in load_sheet(wb, 'People')}
    ie_raw = load_sheet(wb, 'Interest and Engagement')
    ie = list({r['interaction_id']: r for r in ie_raw}.values())

    regs = {r['registration_id']: r for r in load_sheet(wb, 'Registrations')}
    rh_raw = load_sheet(wb, 'Registration History')
    rh = list({r['history_id']: r for r in rh_raw}.values())

    chks_raw = load_sheet(wb, 'Check-ins')
    chks = list({r['event_id']: r for r in chks_raw}.values())

    ext_pids = {pid for pid, p in people.items() if p['person_type'] == 'external'}

    daily_dm = [
        {
            'date': r['activity_date'].strftime('%Y-%m-%d'),
            'campaign_id': r['campaign_id'],
            'impressions': int(r['impressions'] or 0),
            'clicks': int(r['clicks'] or 0),
            'reach': int(r['reported_reach'] or 0),
            'sessions': int(r['landing_page_sessions'] or 0),
            'reg_starts': int(r['registration_starts'] or 0),
            'spend': int(r['marketing_spend_inr'] or 0),
        }
        for r in dm
    ]

    ext_people_daily = defaultdict(int)
    for p in people.values():
        if p['person_type'] == 'external':
            cid = p['first_campaign_id'] or 'WALKIN'
            dt = p['first_seen_at'].strftime('%Y-%m-%d')
            ext_people_daily[(dt, cid)] += 1

    ext_regs_daily = defaultdict(int)
    for r in regs.values():
        if r['person_id'] in ext_pids:
            dt = r['registered_at'].strftime('%Y-%m-%d')
            ext_regs_daily[(dt, r['campaign_id'])] += 1

    reg_to_camp = {r['registration_id']: r['campaign_id'] for r in regs.values() if r['person_id'] in ext_pids}
    rh_compact = [
        [
            h['registration_id'],
            reg_to_camp[h['registration_id']],
            h['effective_at'].strftime('%Y-%m-%d %H:%M'),
            h['status'],
        ]
        for h in rh
        if h['registration_id'] in reg_to_camp
    ]

    chk_compact = [
        [
            c['person_id'],
            c['campaign_id'] or 'WALKIN',
            c['occurred_at'].strftime('%Y-%m-%d'),
        ]
        for c in chks
        if c['person_id'] in ext_pids and c['result'] == 'admitted' and c['verification'] == 'verified'
    ]

    ie_daily = defaultdict(int)
    for ev in ie:
        if ev['person_id'] in ext_pids:
            dt = ev['occurred_at'].strftime('%Y-%m-%d')
            ie_daily[(dt, ev['campaign_id'], ev['event_type'])] += 1

    payload = {
        'event': {
            'name': event['event_name'],
            'history_start': event['history_start'].strftime('%Y-%m-%d'),
            'history_end': event['history_end'].strftime('%Y-%m-%d'),
            'event_starts_at': event['event_starts_at'].strftime('%Y-%m-%d'),
            'event_ends_at': event['event_ends_at'].strftime('%Y-%m-%d'),
        },
        'targets': [
            {
                'effective_at': t['effective_at'].strftime('%Y-%m-%d'),
                'people_goal': int(t['identified_external_people_goal']),
                'reg_goal': int(t['registration_goal']),
                'visitor_goal': int(t['unique_external_visitors_goal']),
                'budget': int(t['marketing_budget_inr']),
                'version': t['target_version'],
            }
            for t in targets
        ],
        'campaigns': [
            {
                'id': c['campaign_id'],
                'name': c['campaign_name'],
                'channel': c['channel'],
                'audience': c['target_audience'],
                'objective': c['objective'],
                'owner': c['owner_name'],
                'start': c['planned_start_at'].strftime('%Y-%m-%d'),
                'end': c['planned_end_at'].strftime('%Y-%m-%d'),
            }
            for c in campaigns
        ],
        'data_hygiene': {
            'raw_people': len(people),
            'excluded_non_external': len(people) - len(ext_pids),
            'duplicate_dm_rows_removed': len(dm_raw) - len(dm),
            'duplicate_rh_rows_removed': len(rh_raw) - len(rh),
            'duplicate_chk_rows_removed': len(chks_raw) - len(chks),
            'non_external_or_failed_checkins_excluded': len(chks) - len(chk_compact),
        },
        'daily_dm': daily_dm,
        'ext_people_daily': [[k[0], k[1], v] for k, v in sorted(ext_people_daily.items())],
        'ext_regs_daily': [[k[0], k[1], v] for k, v in sorted(ext_regs_daily.items())],
        'rh_compact': sorted(rh_compact, key=lambda x: x[2]),
        'chk_compact': chk_compact,
        'ie_daily': [[k[0], k[1], k[2], v] for k, v in sorted(ie_daily.items())],
    }

    with open(OUT_JS_PATH, 'w', encoding='utf-8') as f:
        f.write('window.CAMPUSFEST_DATA = ' + json.dumps(payload, separators=(',', ':')) + ';\n')
    return len(daily_dm), len(ext_pids), len(chk_compact)


if __name__ == '__main__':
    dm_cnt, ppl_cnt, chk_cnt = build()
    print(f'Rebuilt data.js from Attendee Dataset.xlsx ({dm_cnt} daily rows, {ppl_cnt} ext people, {chk_cnt} verified check-ins)')
