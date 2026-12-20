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


def test_diurnal_peak_and_burnoff():
    from shared.diurnal import radiation_fog_intensity

    assert radiation_fog_intensity(6) > radiation_fog_intensity(1)
    assert radiation_fog_intensity(6) > radiation_fog_intensity(16)
    assert radiation_fog_intensity(16) < radiation_fog_intensity(10.5)


def test_reunion_joint_arrival_and_coordinated_lift():
    from shared.reunion import simulate_reunion

    severity, visibility = _scene()
    result = simulate_reunion(severity, visibility, 300, 21)
    lowest = min(item["onTimeProbability"] for item in result["travelers"])
    assert result["jointArrivalProbability"] <= lowest + 1e-9
    assert result["bottleneckTravelerId"] == "lko"
    assert result["coordinatedJointProbability"] > result["jointArrivalProbability"]


def test_stress_explains_when_the_reroute_is_chosen():
    from shared.stress import explain_stress

    severity, visibility = _scene()
    stress = explain_stress(severity, visibility, 160, 11)
    assert stress["tool"] == "explain_reroute_stress"
    assert len(stress["curve"]) == 11
    chosen = [item for item in stress["alternatives"] if item["verdict"] == "chosen"]
    assert len(chosen) == 1
    assert chosen[0]["id"] == "reroute"


def test_lambda_bounds_reject_oversized_bodies_and_cap_trials():
    from shared.limits import bounded_trials, read_json_body

    assert bounded_trials(9000) == 1500
    assert bounded_trials("nope", default=400) == 400
    body, error = read_json_body({"body": "x" * 5000})
    assert body is None
    assert error["statusCode"] == 413


def test_reroute_beats_tight_kanpur_connection():
    severity, visibility = _scene()
    original = simulate_trip(ORIGINAL, severity, visibility, 400, 11)
    reroute = simulate_trip(REROUTE, severity, visibility, 400, 11)
    assert original["connectionSurvival"] < 0.25
    assert reroute["connectionSurvival"] > 0.85
    assert reroute["p90"] >= reroute["p50"]
