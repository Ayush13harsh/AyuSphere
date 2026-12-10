"""Exercise the HTTP handlers with a fixture account and no external traffic."""
import asyncio
import json
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import FastAPI

from app.api import chatbot, symptoms
from app.api.auth import get_current_user


@pytest.fixture
def post():
    service = FastAPI()
    service.include_router(symptoms.router, prefix='/symptoms')
    service.include_router(chatbot.router, prefix='/chatbot')
    service.dependency_overrides[get_current_user] = lambda: {'user_id': 'fixture'}

    def request(path, **body):
        async def send():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=service), base_url='http://fixture') as client:
                return await client.post(path, json=body)
        return asyncio.run(send())
    return request


def test_symptom_summary_and_emergency_override(post):
    data = post('/symptoms/check', symptoms_text='Itchy skin', age_group='child', pain_level=0, fever=False, duration='yesterday').json()
    assert data['recommended_specialist'] == 'Pediatrics' and data['possible_conditions'] == []
    assert 'Pain reported: 0/10' in data['visit_summary'] and 'No fever reported' in data['visit_summary']
    assert post('/symptoms/check', symptoms_text='skin rash').json()['specialty_keyword'] == 'dermatology'
    emergency = post('/symptoms/check', symptoms_text='Chest pain and a rash').json()
    assert emergency['urgent'] and '112' in emergency['guidance']
    assert post('/symptoms/check', symptoms_text=' ').status_code == 422


@pytest.mark.parametrize(('systolic','diastolic','label'), [
    (118,75,'usual'), (124,75,'Elevated'), (125,82,'Stage 1'), (125,90,'Stage 2'),
    (190,85,'Severe'), (165,125,'Severe'), (85,58,'low'), (145,58,'Stage 2')])
def test_pressure_boundaries(post, systolic, diastolic, label):
    response = post('/symptoms/risk-assess', age=35, pregnancy='no', systolic=systolic, diastolic=diastolic)
    assert response.status_code == 200 and label in response.json()['blood_pressure']['range']
    assert 'score' not in response.json()


def test_measurements_and_populations(post):
    for body in ({}, {'height':178}, {'systolic':140}, {'systolic':65,'diastolic':100}):
        assert post('/symptoms/risk-assess', **body).status_code == 422
    values = dict(height=180, weight=80, systolic=175, diastolic=111)
    for more in ({'age':11}, {'age':33,'pregnancy':'pregnant-or-postpartum'}):
        data = post('/symptoms/risk-assess', **values, **more).json()
        assert data['bmi'] is None
        assert data['blood_pressure']['range'] in ('Clinician interpretation needed', 'Prompt maternity assessment needed')
    adult = post('/symptoms/risk-assess', **values, age=35, pregnancy='no', symptoms=['chest pain'], diabetes=True).json()
    assert adult['bmi'] == 24.69 and adult['urgent'] and adult['factors']
    partial = post('/symptoms/risk-assess', symptoms=['sore knee']).json()
    assert partial['blood_pressure'] is None and partial['bmi'] is None


def test_local_chat_privacy_and_followup(post, monkeypatch):
    monkeypatch.setattr(chatbot.settings,'GEMINI_API_KEY','fixture')
    monkeypatch.setattr(chatbot.settings,'GEMINI_NAVIGATION_ENABLED',True)
    classify = AsyncMock(return_value='profile')
    monkeypatch.setattr(chatbot,'classify_with_google',classify)
    reply = post('/chatbot/message',message='Where can I find an eye clinic?').json()
    assert reply['link'] == '/hospitals' and reply['specialty_keyword'] == 'ophthalmology'
    assert post('/chatbot/message',message='How do I add emergency contacts?').json()['link'] == '/contacts'
    assert post('/chatbot/message',message='How?',history=[{'role':'user','text':'My medical ID'}]).json()['link'] == '/medical-id'
    urgent = post('/chatbot/message',message='I have chest pain',share_with_google=True).json()
    assert urgent['link'] == 'tel:112' and urgent['action'] is None
    post('/chatbot/message',message='Change my account',share_with_google=True)
    classify.assert_not_awaited()
    opted = post('/chatbot/message',message='change my details',history=[{'role':'user','text':'prior private message'}],share_with_google=True,adult_confirmed=True).json()
    assert opted['source'] == 'google-topic'
    classify.assert_awaited_once_with('change my details')
    classify.return_value = None
    assert post('/chatbot/message',message='other',share_with_google=True,adult_confirmed=True).json()['source'] == 'local-fallback'
    assert post('/chatbot/message',message=' ',share_with_google=True).status_code == 422


def test_provider_payload_and_output_boundary(monkeypatch):
    seen = []
    def provider(req):
        seen.append(req)
        assert 'key=' not in str(req.url) and req.headers['x-goog-api-key'] == 'fixture'
        assert json.loads(req.content)['contents'] == [{'role':'user','parts':[{'text':'app question'}]}]
        return httpx.Response(200, json={'candidates':[{'content':{'parts':[{'text':'https://untrusted.invalid/'}]}}]})
    client = httpx.AsyncClient(transport=httpx.MockTransport(provider))
    monkeypatch.setattr(chatbot.settings,'GEMINI_API_KEY','fixture')
    monkeypatch.setattr(chatbot.settings,'GEMINI_MODEL','gemini-fixture')
    monkeypatch.setattr(chatbot.httpx,'AsyncClient',lambda **kwargs:client)
    assert asyncio.run(chatbot.classify_with_google('app question')) is None
    assert len(seen) == 1
