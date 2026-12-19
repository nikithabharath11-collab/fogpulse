from shared.fog_physics import radiation_fog_severity
from shared.monte_carlo import ORIGINAL, REROUTE, simulate_trip
from shared.weather import SEVERE, observations_from_table


def _scene():
    rows = observations_from_table(SEVERE, "severe-injection")
    fog = [radiation_fog_severity(row) for row in rows]
    severity = {row["hubId"]: row["index"] for row in fog}
    visibility = {row["hubId"]: row["visibilityM"] for row in rows}
    return severity, visibility


def test_severe_kanpur_is_zero_visibility_fog():
    severity, _visibility = _scene()
    assert severity["CNB"] >= 85
    assert severity["BLR"] < 25


def test_reroute_beats_tight_kanpur_connection():
    severity, visibility = _scene()
    original = simulate_trip(ORIGINAL, severity, visibility, 400, 11)
    reroute = simulate_trip(REROUTE, severity, visibility, 400, 11)
    assert original["connectionSurvival"] < 0.25
    assert reroute["connectionSurvival"] > 0.85
    assert reroute["p90"] >= reroute["p50"]
