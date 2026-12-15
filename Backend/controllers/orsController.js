// Generate human-readable navigation instructions
import axios from "axios";

// Forward and Reverse Geocoding
export const getGeoCode = async (req, res) => {
  const { text, lat, lon } = req.query;

  try {
    let resp;

    const headers = {
      "User-Agent": "SyncFleet/1.0 shaikhmdsaad92@gmail.com",
    };

    // Forward Geocoding
    if (text) {
      resp = await axios.get(
        "https://nominatim.openstreetmap.org/search",
        {
          params: {
            q: text,
            format: "json",
            limit: 1,
          },
          headers,
          timeout: 10000,
        }
      );

      if (resp.data.length > 0) {
        const result = resp.data[0];

        return res.json({
          lat: parseFloat(result.lat),
          lng: parseFloat(result.lon),
          displayName: result.display_name,
        });
      }

      return res.status(404).json({
        message: "Location not found",
      });
    }

    // Reverse Geocoding
    if (lat != null && lon != null) {
      resp = await axios.get(
        "https://nominatim.openstreetmap.org/reverse",
        {
          params: {
            lat,
            lon,
            format: "json",
          },
          headers,
          timeout: 10000,
        }
      );

      if (resp.data?.lat && resp.data?.lon) {
        return res.json({
          lat: parseFloat(resp.data.lat),
          lng: parseFloat(resp.data.lon),
          displayName: resp.data.display_name,
        });
      }

      return res.status(404).json({
        message: "Location not found",
      });
    }

    return res.status(400).json({
      message: "Either text or lat/lon must be provided",
    });
  } catch (error) {
    console.error("Geocoding error:", error.message);

    return res.status(502).json({
      message: "Geocoding request failed",
    });
  }
};

const generateInstruction = (maneuver, roadName) => {
  const { type, modifier, exit } = maneuver;

  const road = roadName ? ` onto ${roadName}` : "";

  const direction = modifier || "straight";

  switch (type) {
    case "depart":
      return roadName
        ? `Start driving on ${roadName}`
        : "Start your journey";

    case "arrive":
      return "You have reached your destination";

    case "turn":
      switch (direction) {
        case "left":
          return `Turn left${road}`;

        case "right":
          return `Turn right${road}`;

        case "slight left":
          return `Turn slightly left${road}`;

        case "slight right":
          return `Turn slightly right${road}`;

        case "sharp left":
          return `Take a sharp left${road}`;

        case "sharp right":
          return `Take a sharp right${road}`;

        case "uturn":
          return `Make a U-turn${road}`;

        default:
          return `Continue straight${road}`;
      }

    case "continue":
    case "new name":
      if (direction === "uturn") {
        return `Make a U-turn${road}`;
      }

      return roadName
        ? `Continue ${direction} on ${roadName}`
        : `Continue ${direction}`;

    case "merge":
      return `Merge ${direction}${road}`;

    case "fork":
      return `Keep ${direction} at the fork${road}`;

    case "on ramp":
      return `Take the ramp ${direction}${road}`;

    case "off ramp":
      return `Take the exit ${direction}${road}`;

    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return exit
        ? `At the roundabout, take exit ${exit}${road}`
        : `Enter the roundabout${road}`;

    case "exit roundabout":
    case "exit rotary":
      return `Exit the roundabout${road}`;

    case "end of road":
      return `At the end of the road, turn ${direction}${road}`;

    default:
      return roadName
        ? `Continue ${direction} on ${roadName}`
        : `Continue ${direction}`;
  }
};

// Validate coordinates
const isValidCoordinate = (value, min, max) => {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  const number = Number(value);

  return (
    Number.isFinite(number) &&
    number >= min &&
    number <= max
  );
};

// OSRM Directions with turn-by-turn navigation
export const getDirections = async (req, res) => {
  const { startLat, startLng, endLat, endLng } = req.query;

  // Validate incoming coordinates
  if (
    !isValidCoordinate(startLat, -90, 90) ||
    !isValidCoordinate(startLng, -180, 180) ||
    !isValidCoordinate(endLat, -90, 90) ||
    !isValidCoordinate(endLng, -180, 180)
  ) {
    return res.status(400).json({
      message: "Valid start and end coordinates are required",
    });
  }

  try {
    const coordinates =
      `${Number(startLng)},${Number(startLat)};` +
      `${Number(endLng)},${Number(endLat)}`;

    const baseUrl =
      process.env.OSRM_URL || "https://router.project-osrm.org";

    const url = `${baseUrl}/route/v1/driving/${coordinates}`;

    const response = await axios.get(url, {
      params: {
        overview: "full",
        geometries: "geojson",
        steps: true,
        alternatives: false,
      },

      timeout: 10000,
    });

    const data = response.data;

    if (
      data.code !== "Ok" ||
      !data.routes ||
      data.routes.length === 0
    ) {
      return res.status(404).json({
        message: "No driving route found",
      });
    }

    const selectedRoute = data.routes[0];

    // Convert OSRM [longitude, latitude]
    // into our existing [latitude, longitude] format
    const route = selectedRoute.geometry.coordinates.map(
      ([lng, lat]) => [lat, lng]
    );

    // Extract all navigation steps
    const rawSteps = selectedRoute.legs.flatMap(
      (leg) => leg.steps
    );

    let cumulativeDistance = 0;

    // Format navigation steps for the mobile application
    const steps = rawSteps.map((step, index) => {
      const maneuver = step.maneuver;

      const [lng, lat] = maneuver.location;

      const roadName =
        step.name || step.ref || "";

      const instruction = generateInstruction(
        maneuver,
        roadName
      );

      const formattedStep = {
        id: index,

        instruction,

        roadName,

        type: maneuver.type,

        modifier: maneuver.modifier || null,

        exit: maneuver.exit ?? null,

        // Distance covered during this step
        distance: step.distance,

        // Estimated duration of this step
        duration: step.duration,

        // Distance from route start to this maneuver
        cumulativeDistance,

        // Exact maneuver position
        location: {
          latitude: lat,
          longitude: lng,
        },

        // Direction before and after maneuver
        bearingBefore: maneuver.bearing_before,

        bearingAfter: maneuver.bearing_after,
      };

      cumulativeDistance += step.distance;

      return formattedStep;
    });

    return res.status(200).json({
      route,

      distance: selectedRoute.distance,

      duration: selectedRoute.duration,

      steps,

      totalSteps: steps.length,
    });
  } catch (error) {
    console.error(
      "OSRM Directions error:",
      error.message
    );

    if (error.code === "ECONNABORTED") {
      return res.status(504).json({
        message: "Directions request timed out",
      });
    }

    if (
      error.response?.data?.code === "NoRoute" ||
      error.response?.data?.code === "NoSegment"
    ) {
      return res.status(404).json({
        message: "No driving route found",
      });
    }

    return res.status(502).json({
      message: "Unable to fetch driving directions",
    });
  }
};