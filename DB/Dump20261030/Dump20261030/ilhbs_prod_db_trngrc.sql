-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `trngrc`
--

DROP TABLE IF EXISTS `trngrc`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `trngrc` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `usrid` bigint unsigned NOT NULL COMMENT 'User Id',
  `trngid` bigint unsigned NOT NULL COMMENT 'Training Id',
  `insid` bigint unsigned NOT NULL COMMENT 'Institute Id',
  `dtefrm` date DEFAULT NULL COMMENT 'Date From',
  `dteto` date DEFAULT NULL COMMENT 'Date To',
  `trnsrt` date DEFAULT NULL COMMENT 'Training Start From',
  `trnend` date DEFAULT NULL COMMENT 'Training End',
  `trngnm` bigint unsigned DEFAULT NULL COMMENT 'Nomination Training Id',
  `vldty` int DEFAULT NULL COMMENT 'Certificate Validity',
  `score` int DEFAULT NULL COMMENT 'Marks',
  `result` tinyint NOT NULL DEFAULT '0' COMMENT 'Training Result 0=>fail, 1=>pass',
  `rcdfrm` date DEFAULT NULL COMMENT 'Recertificate Date From',
  `rcdto` date DEFAULT NULL COMMENT 'Recertificate Date To',
  `rvldty` int DEFAULT NULL COMMENT 'Recertificate Validity',
  `rinsid` bigint unsigned DEFAULT NULL COMMENT 'Recertificate Institute Id',
  `status` tinyint NOT NULL DEFAULT '0',
  `certno` bigint unsigned DEFAULT NULL,
  `descrp` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Description',
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `trngtp` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Training Type',
  `trngmd` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Training Mode',
  `imgpth` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Image Path',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `vltdby` bigint unsigned DEFAULT NULL COMMENT 'Validated By',
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `vltdat` timestamp NULL DEFAULT NULL COMMENT 'Validated At',
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  KEY `trngrc_cretby_foreign` (`cretby`),
  KEY `trngrc_mdfyby_foreign` (`mdfyby`),
  KEY `trngrc_usrid_foreign` (`usrid`),
  KEY `trngrc_trngid_foreign` (`trngid`),
  KEY `trngrc_insid_foreign` (`insid`),
  KEY `trngrc_trngnm_foreign` (`trngnm`),
  KEY `trngrc_vltdby_foreign` (`vltdby`),
  CONSTRAINT `trngrc_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `trngrc_insid_foreign` FOREIGN KEY (`insid`) REFERENCES `insts` (`uniqid`),
  CONSTRAINT `trngrc_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `trngrc_trngid_foreign` FOREIGN KEY (`trngid`) REFERENCES `trngs` (`uniqid`),
  CONSTRAINT `trngrc_trngnm_foreign` FOREIGN KEY (`trngnm`) REFERENCES `trngnm` (`uniqid`),
  CONSTRAINT `trngrc_usrid_foreign` FOREIGN KEY (`usrid`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `trngrc_vltdby_foreign` FOREIGN KEY (`vltdby`) REFERENCES `usrtab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=4962 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:12
