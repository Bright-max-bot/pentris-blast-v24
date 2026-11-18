Tests kept for reference but not in the default run:
- t_recovery.py, t_dealer.py: compare the current dealer/recovery against the old v2.4 page (not shipped).
- t_profile_ui.py: targets a removed signalling server (port 8792).
- t_turn_needs_coturn.py, t_spec2_needs_coturn.py: need a real TURN server on 127.0.0.1:3478 and full UI pairing; not runnable in the migration sandbox, so their status is UNVERIFIED.
