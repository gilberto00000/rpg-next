export const moveMapToken = ({ data }) =>
  request("actions/moveMapToken/", "POST", data);
export const getTableMap = ({ data }) =>
  request("actions/getTableMap/", "POST", data);
export const toggleMapDoor = ({ data }) =>
  request("actions/toggleMapDoor/", "POST", data);
export const travelThroughConnection = ({ data }) =>
  request("actions/travelThroughConnection/", "POST", data);
export const joinTableByCode = ({ data }) =>
  request("actions/joinTableByCode/", "POST", data);
export const runTableAutomations = ({ data }) =>
  request("actions/runTableAutomations/", "POST", data);
import { request } from "./client";
export const mapInteraction=({action,data})=>request("actions/"+action+"/","POST",data);
